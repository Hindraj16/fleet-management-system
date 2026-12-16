from .base import *

DEBUG = True

ALLOWED_HOSTS = [
    "localhost",
    "127.0.0.1",    
    # "192.168.17.1",
    # "sighing-distort-reveal.ngrok-free.dev",
]

# React + Vite development URLs
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    # "https://sighing-distort-reveal.ngrok-free.dev",
]

CSRF_TRUSTED_ORIGINS = [
    # "https://sighing-distort-reveal.ngrok-free.dev",
]

# Local MySQL database
DATABASES["default"].update({
    "NAME": os.environ.get("DB_NAME", "fleet_management"),
    "USER": os.environ.get("DB_USER", "root"),
    "PASSWORD": os.environ.get("DB_PASSWORD", "dHIRAJ@123"),
    "HOST": os.environ.get("DB_HOST", "localhost"),
    "PORT": os.environ.get("DB_PORT", "3306"),
})
