
import os
from celery import Celery

os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings.production"
)

app = Celery("config")

# Load Celery settings from Django settings
app.config_from_object(
    "django.conf:settings",
    namespace="CELERY"
)

# Automatically discover tasks.py files
app.autodiscover_tasks()    