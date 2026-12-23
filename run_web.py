"""Startup script for TideSonar Web Application."""

import uvicorn

if __name__ == "__main__":
    print("Starting TideSonar Web Application...")
    print("Access at: http://localhost:8000")
    print("Press Ctrl+C to stop")

    uvicorn.run(
        "tidesonar.web:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        log_level="info"
    )
