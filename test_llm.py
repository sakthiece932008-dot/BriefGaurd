import unittest, json
from unittest.mock import patch
from fastapi.testclient import TestClient
import app

SRC='Build a dashboard. Maybe add alerts. No payments are required. The deadline is ASAP. The budget is ₹5000.'
def candidate(category,evidence,status='confirmed',deliverable=False):
    return dict(category=category,evidence=evidence,status=status,deliverable=deliverable,reason='',question='')
def verdict(index,supported=True,positive_deliverable=False):
    return dict(index=index,supported=supported,positive_deliverable=positive_deliverable,reason='Needs clarification' if not supported else '')
def fixture(system,data,schema):
    if schema is app.Extraction:
        return schema.model_validate(dict(items=[candidate('scope','Build a dashboard.',deliverable=True),candidate('features','Maybe add alerts.',deliverable=True),candidate('features','No payments are required.',deliverable=True),candidate('deadline','The deadline is ASAP.'),candidate('budget','The budget is ₹5000.'),candidate('features','Include an admin panel.',deliverable=True)],missing=['budget','acceptance']))
    return schema.model_validate(dict(verdicts=[verdict(0,True,True),verdict(2,True,True),verdict(3,False),verdict(4)]))
class Tests(unittest.TestCase):
    def test_verification(self):
        r=app.analyze_llm(SRC,fixture)
        self.assertEqual(r['rejected_evidence'],1)
        self.assertEqual(r['deliverables'],['Build a dashboard.'])
        self.assertEqual({x['key'] for x in r['missing']},{'acceptance'})
        self.assertEqual(len(r['confirmed']),3)
        self.assertEqual(len(r['unclear']),2)
        self.assertEqual(r['original'],SRC)
        self.assertNotIn('Include an admin panel.',str(r))
    def test_vague_deadline_omitted_by_model(self):
        text='Build a dashboard. The deadline is ASAP. The budget is INR 5000.'
        def fake(system,data,schema):
            if schema is app.Extraction:
                return schema.model_validate(dict(items=[candidate('scope','Build a dashboard.',deliverable=True),candidate('budget','The budget is INR 5000.')],missing=['deadline','acceptance']))
            return schema.model_validate(dict(verdicts=[verdict(0,True,True),verdict(1)]))
        r=app.analyze_llm(text,fake)
        self.assertEqual([x['evidence'] for x in r['unclear']],['The deadline is ASAP.'])
        self.assertNotIn('deadline',{x['key'] for x in r['missing']})
        self.assertEqual(len(r['confirmed']),2)
    def test_vague_deadline_incorrectly_confirmed(self):
        text='Build a dashboard. The deadline is ASAP.'
        def fake(system,data,schema):
            if schema is app.Extraction:
                return schema.model_validate(dict(items=[candidate('scope','Build a dashboard.',deliverable=True),candidate('deadline','The deadline is ASAP.')],missing=[]))
            return schema.model_validate(dict(verdicts=[verdict(0,True,True),verdict(1)]))
        r=app.analyze_llm(text,fake)
        self.assertEqual([x['key'] for x in r['confirmed']],['scope'])
        self.assertEqual([x['key'] for x in r['unclear']],['deadline'])
    def test_unicode_offsets(self):
        self.assertEqual(app.span('😀 Build it','Build it'),(3,11))
    def test_invalid_evidence(self):
        def fake(system,data,schema): return schema.model_validate(dict(items=[candidate('scope','not there')],missing=[]))
        with self.assertRaises(ValueError): app.analyze_llm(SRC,fake)
    def test_missing_audit(self):
        def fake(system,data,schema):
            if schema is app.Audit: return schema.model_validate(dict(verdicts=[]))
            return fixture(system,data,schema)
        with self.assertRaises(ValueError): app.analyze_llm(SRC,fake)
    def test_embedded_http_contract(self):
        class Response:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def read(self):return json.dumps({'choices':[{'finish_reason':'stop','message':{'content':json.dumps({'items':[],'missing':[]})}}]}).encode()
        with patch('app.urlopen',return_value=Response()) as req:
            app.chat('system',{'source':SRC},app.Extraction)
            payload=json.loads(req.call_args.args[0].data)
            self.assertEqual(req.call_args.args[0].full_url,app.BASE+'/v1/chat/completions')
            self.assertEqual(payload['model'],app.MODEL)
            self.assertEqual(payload['response_format']['schema'],app.Extraction.model_json_schema())
            self.assertFalse(payload['stream'])
    def test_api_success_with_mock(self):
        with patch('app.analyze_llm',side_effect=lambda text,**kwargs: result):
            response=TestClient(app.app).post('/api/analyze',json={'text':SRC})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.json()['engine'],'llm')
    def test_api_failure(self):
        with patch('app.analyze_llm',side_effect=OSError('offline')):
            self.assertEqual(TestClient(app.app).post('/api/analyze',json={'text':SRC}).status_code,503)
    def test_home_and_validation(self):
        client=TestClient(app.app)
        self.assertIn('Fast AI',client.get('/').text)
        self.assertEqual(client.post('/api/analyze',json={'text':'abc'}).status_code,422)
class FastTests(unittest.TestCase):
    def test_one_call_and_grounding(self):
        calls=[]
        def fake(system,data,schema):
            calls.append(schema)
            return schema.model_validate(dict(items=[dict(category='scope',evidence='Build a dashboard.',status='confirmed',deliverable=True),dict(category='deadline',evidence='The deadline is ASAP.',status='confirmed',deliverable=False),dict(category='features',evidence='Invented login.',status='confirmed',deliverable=True)],missing=['budget']))
        r=app.analyze_llm(SRC,fake,mode='fast')
        self.assertEqual(calls,[app.FastExtraction])
        self.assertEqual(r['deliverables'],['Build a dashboard.'])
        self.assertEqual(r['rejected_evidence'],1)
        self.assertEqual([i['key'] for i in r['unclear']],['deadline'])
        self.assertEqual(r['analysis_mode'],'fast')
        self.assertGreaterEqual(r['elapsed_seconds'],0)
    def test_fast_conflict_and_clipped_negation(self):
        text='No payments are required. Include payments. Do not add login.'
        def fake(system,data,schema):
            return schema.model_validate(dict(items=[dict(category='features',evidence=e,status='confirmed',deliverable=True) for e in ['No payments are required.','Include payments.','add login.']],missing=[]))
        r=app.analyze_llm(text,fake,mode='fast')
        self.assertEqual(r['confirmed'],[])
        self.assertEqual(r['deliverables'],[])
        self.assertEqual(len(r['unclear']),3)
    def test_api_modes(self):
        with patch('app.analyze_llm',return_value=result) as f:
            c=TestClient(app.app)
            self.assertEqual(c.post('/api/analyze',json={'text':SRC}).status_code,200)
            f.assert_called_with(SRC,mode='fast')
            self.assertEqual(c.post('/api/analyze',json={'text':SRC,'mode':'thorough'}).status_code,200)
            f.assert_called_with(SRC,mode='thorough')
class HybridTests(unittest.TestCase):
    sample='I need a modern e-commerce website for my clothing business with product listings, customer login and online payments. My budget is ₹25,000. The website should be mobile-friendly and completed quickly. I will provide the product images.'
    def fixture(self,system,data,schema):
        self.assertIs(schema,app.HybridExtraction)
        return schema.model_validate({'i':[{'c':'features','s':'c','e':'product listings','d':True},{'c':'budget','s':'c','e':'My budget is ₹25,000','d':False},{'c':'content','s':'u','e':'I will provide the product images','d':False},{'c':'design','s':'u','e':'modern','d':False},{'c':'deadline','s':'u','e':'completed quickly','d':False}], 'm':['scope','acceptance']})
    def test_reported_errors(self):
        r=app.analyze_llm(self.sample,self.fixture,mode='hybrid')
        self.assertTrue(any(x['key']=='scope' and 'e-commerce website' in x['evidence'] for x in r['confirmed']))
        self.assertTrue(any(x['key']=='content' and 'I will provide' in x['evidence'] for x in r['confirmed']))
        self.assertFalse(any(x['key']=='scope' for x in r['missing']))
        self.assertFalse(any(x['key']=='content' for x in r['unclear']))
        self.assertTrue(any(x['key']=='design' for x in r['unclear']))
        self.assertTrue(any(x['key']=='deadline' for x in r['unclear']))
        for x in r['confirmed']+r['unclear']: self.assertEqual(self.sample[x['start']:x['end']],x['evidence'])
    def test_supplement_abstains_on_conditions(self):
        for source in ['I need a website if approved. I will provide the product images.', 'I need a website. I will provide the product images. But I will not supply them.', 'I need a website. I will provide the product images or the developer will.']:
            c,u,d=[],[],[]
            app.supplement_explicit(source,c,u,d)
            self.assertEqual(c,[])
    def test_multiple_responsibilities_abstain(self):
        c,u,d=[],[],[]
        app.supplement_explicit('I will provide the product images. The client will supply the images.',c,u,d)
        self.assertEqual(c,[])
    def test_no_invalid_llm_success(self):
        def bad(system,data,schema): return schema.model_validate({'i':[{'c':'scope','s':'c','e':'Invented app','d':True}],'m':[]})
        with self.assertRaises(ValueError): app.analyze_llm(self.sample,bad,mode='hybrid')
    def test_api_hybrid(self):
        with patch('app.analyze_llm',return_value={'engine':'llm'}) as f:
            self.assertEqual(TestClient(app.app).post('/api/analyze',json={'text':self.sample,'mode':'hybrid'}).status_code,200)
            f.assert_called_once_with(self.sample,mode='hybrid')
result=app.analyze_llm(SRC,fixture)
if __name__=='__main__':unittest.main(verbosity=2)
