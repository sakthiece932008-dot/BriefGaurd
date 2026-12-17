import unittest, os, tempfile
from unittest.mock import patch
from fastapi.testclient import TestClient
from app import app

class DatabaseTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        override=patch.dict(os.environ,BRIEFGUARD_DB=temp.name+'/workspace.db')
        override.start()
        self.addCleanup(override.stop)
        self.client=TestClient(app)
        self.url='/api/workspace'
        self.data=dict(schema=1,projects=[],dark=True)

    def test_save_reload_and_race(self):
        self.assertEqual(self.client.get(self.url).json()['rev'],0)
        for expected in (200,409):
            self.assertEqual(self.client.put(self.url,json=dict(data=self.data,rev=0)).status_code,expected)
        self.assertEqual(TestClient(app).get(self.url).json()['data'],self.data)

    def test_recovery(self):
        for i in range(2):
            self.client.put(self.url,json=dict(data=dict(self.data,dark=not i),rev=i))
        self.assertTrue(self.client.get(self.url+'?previous=true').json()['data']['dark'])

    def test_origin(self):
        for headers in [{'Origin':'https://example.org'},{'host':'example.org'}]:
            self.assertEqual(self.client.get(self.url,headers=headers).status_code,403)

    def test_bad_input(self):
        self.assertEqual(self.client.put(self.url,json={'rev':0,'data':{}}).status_code,422)
        self.assertEqual(self.client.put(self.url,content='bad').status_code,415)
        self.assertIsNone(self.client.get(self.url).json()['data'])

    def test_asset_boundary(self):
        self.assertEqual(self.client.get('/workspace.js').status_code,200)
        self.assertEqual(self.client.get('/app.py').status_code,404)

