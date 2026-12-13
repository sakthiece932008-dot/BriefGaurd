import unittest
from test_release import row, analyze
from live_checks import CASES

class ConflictGuardTests(unittest.TestCase):
    def test_cross_category_stm32(self):
        s=CASES[5][1]
        for category in ['scope','constraints','other','features','design']:
            with self.subTest(category=category):
                r=analyze(s,[row('scope','smart home automation system',d=True),row(category,'Bluetooth connectivity is not allowed.'),row(category,'Bluetooth control',d=True),row('budget','INR 3000'),row('deadline','within 15 days')])
                self.assertFalse(any('bluetooth' in x['evidence'].lower() for x in r['confirmed']))
                self.assertFalse(any('bluetooth' in d.lower() for d in r['deliverables']))
                self.assertTrue(any('not allowed' in x['evidence'].lower() for x in r['unclear']))
                self.assertTrue(any('must support bluetooth' in x['evidence'].lower() for x in r['unclear']))
                for key,word in CASES[5][2]:
                    self.assertTrue(any(x['key']==key and word in x['evidence'].lower() for x in r['confirmed']), (key,word))
                for x in r['confirmed']+r['unclear']:
                    self.assertEqual(s[x['start']:x['end']],x['evidence'])
    def test_cross_category_negative_only_not_conflict(self):
        s='Build a dashboard. Do not include Bluetooth control.'
        r=analyze(s,[row('scope','Build a dashboard',d=True),row('constraints','Do not include Bluetooth control')])
        self.assertTrue(any(x['key']=='constraints' and 'Bluetooth' in x['evidence'] for x in r['confirmed']))
        self.assertFalse(any('Bluetooth' in d for d in r['deliverables']))
    def test_positive_only_not_conflict(self):
        s='Build a mobile app. Include Bluetooth control.'
        r=analyze(s,[row('scope','Build a mobile app',d=True),row('features','Bluetooth control',d=True)])
        self.assertTrue(any('Bluetooth control' in x['evidence'] for x in r['confirmed']))
    def test_other_category_exact_feature_conflict(self):
        s='Build a dashboard. Include online payments. Online payments are not allowed.'
        r=analyze(s,[row('scope','Build a dashboard',d=True),row('other','online payments',d=True),row('constraints','Online payments are not allowed')])
        self.assertFalse(any('payments' in x['evidence'].lower() for x in r['confirmed']))
        self.assertFalse(any('payments' in d.lower() for d in r['deliverables']))
