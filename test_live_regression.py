"""Reproduce live screenshot failures using deliberately incomplete model outputs."""
import unittest
from test_release import row,analyze
class LiveRegressions(unittest.TestCase):
    def check(self,r,source,expected):
        for key,word in expected:
            self.assertTrue(any(x['key']==key and word.lower() in x['evidence'].lower() for x in r['confirmed']), f"Missing {key}: {word}; {r['confirmed']}")
        for x in r['confirmed']+r['unclear']:
            self.assertEqual(source[x['start']:x['end']],x['evidence'])
        self.assertFalse(set(x['key'] for x in r['confirmed']+r['unclear']) & set(x['key'] for x in r['missing']))
    def test_vague(self):
        s='Build a modern website for my business. It should be attractive, user-friendly and completed as soon as possible.'
        r=analyze(s,[row('scope','modern website for my business','u'),row('design','modern','u'),row('design','attractive','u'),row('design','user-friendly','u'),row('deadline','completed as soon as possible','u')],['budget','features','content','acceptance'])
        self.check(r,s,[('scope','website')])
        self.assertEqual(len(r['confirmed']),1)
        self.assertTrue(any('website' in d for d in r['deliverables']))
        self.assertFalse(any(x['key']=='scope' for x in r['unclear']))
    def test_detailed(self):
        s='Develop an e-commerce website with product listings, customer registration, shopping cart and Razorpay payment integration. The budget is INR 25000 and the deadline is 30 December 2026. I will provide all product images and descriptions. The website must support mobile devices.'
        r=analyze(s,[row('scope','e-commerce website',d=True),row('features','product listings',d=True),row('features','customer registration',d=True),row('features','payment integration',d=True),row('features','shopping cart',d=True),row('features','Razorpay payment integration','u'),row('design','support mobile devices','u'),row('content','I will provide all product images and descriptions','u')],['budget','deadline','acceptance'])
        self.check(r,s,[('scope','e-commerce website'),('features','product listings'),('features','customer registration'),('features','shopping cart'),('features','Razorpay payment integration'),('budget','25000'),('deadline','30 December 2026'),('content','product images and descriptions'),('design','mobile devices')])
        self.assertEqual(len(r['confirmed']),9)
        self.assertFalse(r['unclear'])
        self.assertEqual(len(r['deliverables']),5)
    def test_iot(self):
        s='Build an ESP32-based smart irrigation system using a soil moisture sensor, relay module and water pump. The system must automatically control irrigation and display real-time sensor readings. Add Wi-Fi monitoring if the budget permits. The maximum budget is INR 2000.'
        r=analyze(s,[row('budget','maximum budget is INR 2000'),row('design','Build an ESP32-based smart irrigation system using a soil moisture sensor, relay module and water pump','u'),row('features','automatically control irrigation','u'),row('features','display real-time sensor readings','u')],['scope','deadline','acceptance'])
        self.check(r,s,[('scope','ESP32-based smart irrigation system'),('features','soil moisture sensor'),('features','relay module'),('features','water pump'),('features','automatically control irrigation'),('features','display real-time sensor readings'),('budget','2000')])
        self.assertTrue(any('Wi-Fi monitoring' in x['evidence'] for x in r['unclear']))
        self.assertFalse(any('Wi-Fi monitoring' in x['evidence'] for x in r['confirmed']))
        self.assertEqual(len(r['deliverables']),6)
        self.assertFalse(any(x['key']=='design' for x in r['unclear']))
    def test_conflicting_dates(self):
        s='Develop a food delivery application with customer login, order tracking and online payments. Customer login must not be included. The application must be completed within 10 days, but the delivery deadline is 30 days. The budget is INR 15000.'
        r=analyze(s,[row('scope','food delivery application',d=True),row('features','customer login',d=True),row('features','online payments',d=True),row('deadline','10 days'),row('budget','INR 15000')],['acceptance'])
        self.check(r,s,[('scope','food delivery application'),('features','order tracking'),('features','online payments'),('budget','15000')])
        self.assertFalse(any(x['key']=='deadline' or 'login' in x['evidence'].lower() for x in r['confirmed']))
        self.assertTrue(any('30 days' in x['evidence'] for x in r['unclear']))
    def test_conditional_and_excluded_values(self):
        s='Build a dashboard. The budget is INR 25000 if approved. Do not provide mobile support. The client might provide images.'
        r=analyze(s,[row('scope','Build a dashboard.',d=True),row('budget','INR 25000'),row('design','mobile support','u'),row('content','might provide images','u')])
        self.assertFalse(any(x['key'] in ('budget','design','content') for x in r['confirmed']))
if __name__=='__main__': unittest.main()
