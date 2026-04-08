# Standalone script to run the FastAPI backend server
import os
import uvicorn

if __name__ == "__main__":
    # Allow frontend dev server to connect
    os.environ["FRONTEND_ORIGINS"] = "http://localhost:5173,http://localhost:5174,http://localhost:5175"
    
    print("Starting Ethiopia Accident Severity API...")
    print("Backend will be available at: http://127.0.0.1:8000")
    print("API docs available at: http://127.0.0.1:8000/docs")
    print("\nPress Ctrl+C to stop the server\n")
    
    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        log_level="info"
    )
