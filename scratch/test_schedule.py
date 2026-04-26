import time, schedule
from engine.main import run_sample_cycle
print('Testing schedule 1 min...')
schedule.every(1).minutes.do(run_sample_cycle)
start=time.time()
while time.time()-start < 70:
    schedule.run_pending()
    time.sleep(5)
print("Finished test")
