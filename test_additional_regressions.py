import unittest
from test_release import row,analyze
class AdditionalTests(unittest.TestCase):
    def test_desktop_exclusions(self):
        s='Build a desktop inventory management application using Python and SQLite. Include product registration, stock tracking, invoice generation and CSV export. Do not include online payments or cloud storage. The application must work offline. Our company will provide the existing inventory data. The budget has not been decided. Deliver the application within three weeks and make it easy to use.'
        r=analyze(s,[row('features','product registration',d=True),row('features','invoice generation',d=True),row('deadline','Deliver the application within three weeks'),row('features','inventory management',d=True),row('features','CSV export',d=True),row('features','stock tracking',d=True),row('design','make it easy to use','u'),row('scope','Build a desktop inventory management application using Python and SQLite'),row('scope','Do not include online payments or cloud storage'),row('scope','The application must work offline'),row('scope','Our company will provide the existing inventory data'),row('features','Do not include online payments or cloud storage','u')],['budget','acceptance'])
        for key,word in [('scope','desktop inventory management application'),('constraints','Python and SQLite'),('constraints','Do not include online payments or cloud storage'),('constraints','work offline'),('content','Our company will provide'),('deadline','three weeks'),('features','product registration'),('features','stock tracking'),('features','invoice generation'),('features','CSV export')]:
            self.assertTrue(any(x['key']==key and word.lower() in x['evidence'].lower() for x in r['confirmed']), (key,word,r['confirmed']))
        self.assertFalse(any('payment' in d.lower() or 'cloud storage' in d.lower() for d in r['deliverables']))
        self.assertEqual({x['key'] for x in r['missing']},{'budget','acceptance'})
        self.assertTrue(any('easy to use' in x['evidence'] for x in r['unclear']))
        self.assertFalse(any(x['key']=='scope' for x in r['unclear']))
    def test_distinct_features(self):
        s='Build a dashboard. Include reports. Do not include online payments.'
        r=analyze(s,[row('scope','Build a dashboard',d=True),row('features','reports',d=True),row('features','Do not include online payments','c',False)])
        self.assertTrue(any(x['key']=='features' and 'reports' in x['evidence'] for x in r['confirmed']))
        self.assertTrue(any(x['key']=='constraints' and 'payments' in x['evidence'] for x in r['confirmed']))
        self.assertFalse(any('payments' in d for d in r['deliverables']))
    def test_bluetooth_conflict(self):
        s='Design a smart home automation system using an STM32 microcontroller, temperature sensor and four-channel relay module. The system must support Bluetooth control. Bluetooth connectivity is not allowed. The maximum budget is INR 3000. Complete the prototype within 15 days. I will provide the power supply.'
        r=analyze(s,[row('scope','smart home automation system',d=True),row('features','Bluetooth control',d=True),row('features','Bluetooth connectivity is not allowed','u'),row('budget','INR 3000'),row('deadline','within 15 days'),row('content','I will provide the power supply','u')])
        self.assertFalse(any('Bluetooth' in x['evidence'] for x in r['confirmed']))
        self.assertTrue(any('Bluetooth' in x['evidence'] for x in r['unclear']))
        self.assertTrue(any('STM32' in x['evidence'] for x in r['confirmed']))
    def test_exclusion_does_not_hide_conflict(self):
        s='Build a website. Include online payments. Do not include online payments.'
        r=analyze(s,[row('scope','Build a website',d=True),row('features','online payments',d=True)])
        self.assertFalse(any('payments' in x['evidence'] for x in r['confirmed']))
        self.assertFalse(any('payments' in d for d in r['deliverables']))

    def test_android_features(self):
        s='Develop an Android application for a college attendance management system. It must support student login, faculty login, QR code attendance and monthly attendance reports. The maximum budget is INR 18000 and the deadline is 25 December 2026. Add facial recognition only if technically feasible. The interface should look professional.'
        r=analyze(s,[row('scope','Develop an Android application for a college attendance management system','u'),row('features','student login, faculty login, QR code attendance and monthly attendance reports','u'),row('design','professional','u')],['budget','deadline','acceptance'])
        for key,word in [('scope','Android application'),('features','student login'),('features','faculty login'),('features','QR code attendance'),('features','monthly attendance reports'),('budget','18000'),('deadline','25 December 2026')]:
            self.assertTrue(any(x['key']==key and word.lower() in x['evidence'].lower() for x in r['confirmed']), (key,word,r['confirmed']))
        self.assertTrue(any('facial recognition' in x['evidence'] for x in r['unclear']))
        self.assertFalse(any('facial recognition' in d for d in r['deliverables']))
    def test_retry_truncated_model(self):
        import app,json,io
        from unittest.mock import patch
        payload={'i':[{'c':'scope','s':'c','e':'Build a website','d':True}],'m':[]}
        replies=[io.BytesIO(json.dumps({'choices':[{'finish_reason':'length','message':{'content':'{'}}]}).encode()),io.BytesIO(json.dumps({'choices':[{'finish_reason':'stop','message':{'content':json.dumps(payload)}}]}).encode())]
        with patch('app.urlopen',side_effect=replies) as request:
            r=app.chat('test',{'source':'Build a website'},app.HybridExtraction)
            self.assertEqual(r.i[0].e,'Build a website')
            self.assertEqual([json.loads(c.args[0].data)['max_tokens'] for c in request.call_args_list],[1024,2048])
