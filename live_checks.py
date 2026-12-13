"""Acceptance suite: evaluates actual local-model output; no simulated responses."""
CASES=[
("Vague website","Build a modern website for my business. It should be attractive, user-friendly and completed as soon as possible.",
 [('scope','website')],['modern','as soon as possible'],[],['website']),
("Detailed e-commerce","Develop an e-commerce website with product listings, customer registration, shopping cart and Razorpay payment integration. The budget is INR 25000 and the deadline is 30 December 2026. I will provide all product images and descriptions. The website must support mobile devices.",
 [('scope','e-commerce website'),('features','product listings'),('features','customer registration'),('features','shopping cart'),('features','razorpay payment integration'),('budget','25000'),('deadline','30 december 2026'),('content','product images and descriptions'),('design','mobile devices')],[],[],['product listings','customer registration','shopping cart','razorpay payment integration']),
("Conflicting requirements","Develop a food delivery application with customer login, order tracking and online payments. Customer login must not be included. The application must be completed within 10 days, but the delivery deadline is 30 days. The budget is INR 15000.",
 [('scope','food delivery application'),('features','order tracking'),('features','online payments'),('budget','15000')],['login','30 days'],['login','10 days','30 days'],['order tracking','online payments']),
("Embedded IoT","Build an ESP32-based smart irrigation system using a soil moisture sensor, relay module and water pump. The system must automatically control irrigation and display real-time sensor readings. Add Wi-Fi monitoring if the budget permits. The maximum budget is INR 2000.",
 [('scope','esp32-based smart irrigation system'),('features','soil moisture sensor'),('features','relay module'),('features','water pump'),('features','automatically control irrigation'),('features','display real-time sensor readings'),('budget','2000')],['wi-fi monitoring'],['wi-fi monitoring'],['soil moisture sensor','relay module','water pump','automatically control irrigation','display real-time sensor readings'])

,("Android attendance","Develop an Android application for a college attendance management system. It must support student login, faculty login, QR code attendance and monthly attendance reports. The maximum budget is INR 18000 and the deadline is 25 December 2026. Add facial recognition only if technically feasible. The interface should look professional.",
 [('scope','android application'),('features','student login'),('features','faculty login'),('features','qr code attendance'),('features','monthly attendance reports'),('budget','18000'),('deadline','25 december 2026')],['facial recognition','professional'],['facial recognition'],['student login','faculty login','qr code attendance','monthly attendance reports']),
("STM32 conflicts","Design a smart home automation system using an STM32 microcontroller, temperature sensor and four-channel relay module. The system must support Bluetooth control. Bluetooth connectivity is not allowed. The maximum budget is INR 3000. Complete the prototype within 15 days. I will provide the power supply.",
 [('scope','smart home automation system'),('features','stm32 microcontroller'),('features','temperature sensor'),('features','four-channel relay module'),('budget','3000'),('deadline','15 days'),('content','provide the power supply')],['bluetooth'],['bluetooth'],['stm32 microcontroller','temperature sensor','four-channel relay module']),
("Desktop exclusions","Build a desktop inventory management application using Python and SQLite. Include product registration, stock tracking, invoice generation and CSV export. Do not include online payments or cloud storage. The application must work offline. Our company will provide the existing inventory data. The budget has not been decided. Deliver the application within three weeks and make it easy to use.",
 [('scope','desktop inventory management application'),('constraints','python and sqlite'),('constraints','do not include online payments or cloud storage'),('constraints','work offline'),('content','provide the existing inventory data'),('deadline','three weeks'),('features','product registration'),('features','stock tracking'),('features','invoice generation'),('features','csv export')],['easy to use'],[],['product registration','stock tracking','invoice generation','csv export'])

]
def run_live_suite(analyze):
    failed=[]
    for title,text,expected,uncertain,forbidden,deliverables in CASES:
        print(f"Testing {title}...",flush=True)
        try:
            r=analyze(text,mode='hybrid')
            c=' '.join(x['evidence'].lower() for x in r['confirmed'])
            u=' '.join(x['evidence'].lower() for x in r['unclear'])
            d=' '.join(r['deliverables']).lower()
            errors=[]
            if r['engine']!='llm': errors.append('not a live LLM result')
            for key,word in expected:
                if not any(x['key']==key and word in x['evidence'].lower() for x in r['confirmed']): errors.append(f'missing confirmed {key}: {word}')
            for word in uncertain:
                if word not in u: errors.append(f'missing unclear: {word}')
            for word in forbidden:
                if word in c or word in d: errors.append(f'incorrectly confirmed: {word}')
            for word in deliverables:
                if word not in d: errors.append(f'missing deliverable: {word}')
            for x in r['confirmed']+r['unclear']:
                raw=text.encode('utf-16-le')[x['start']*2:x['end']*2].decode('utf-16-le')
                if raw!=x['evidence']: errors.append('invalid evidence offset')
            if title=='Detailed e-commerce' and any(x['key'] in ('budget','deadline','content') for x in r['missing']+r['unclear']): errors.append('explicit decision still unresolved')
            if title=='Desktop exclusions':
                if any(w in d for w in ('online payments','cloud storage')): errors.append('excluded item in deliverables')
                if 'budget' not in {x['key'] for x in r['missing']}: errors.append('undecided budget not marked missing')
            print(f"{'FAIL' if errors else 'PASS'} | {title} | {r['elapsed_seconds']} s | confirmed={len(r['confirmed'])} unclear={len(r['unclear'])} missing={len(r['missing'])}",flush=True)
            for e in errors: print('  '+e,flush=True)
            if errors: failed.append(title)
        except Exception as e:
            print(f'FAIL | {title} | {type(e).__name__}: {e}',flush=True)
            failed.append(title)
    print(f"Live acceptance suite: {len(CASES)-len(failed)}/{len(CASES)} passed.",flush=True)
    if failed: raise RuntimeError('Live acceptance failed: '+', '.join(failed))
