from fastapi import FastAPI, Header, HTTPException
from engine.main import run_sample_cycle
import engine.config as config
import logging

# Set up logging to match main.py
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("engine-server")

app = FastAPI(title="LEAPS Roll Optimizer Engine Trigger")

@app.get("/health")
def health():
    return {"status": "ok", "timestamp": config.datetime.utcnow().isoformat()}

@app.post("/trigger")
async def trigger_cycle(x_api_key: str = Header(None)):
    """
    Endpoint called by Cloud Scheduler to trigger a sampling cycle.
    """
    # Simple security check if API Key is configured
    if config.DASHBOARD_API_KEY and x_api_key != config.DASHBOARD_API_KEY:
        logger.warning("Unauthorized trigger attempt")
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    logger.info("Trigger received: Starting sample cycle")
    try:
        # run_sample_cycle already handles market hours check internally
        run_sample_cycle()
        return {"status": "success", "message": "Cycle completed"}
    except Exception as e:
        logger.error(f"Cycle failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
