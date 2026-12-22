# WorldQuest backend: Django + Channels served by Daphne (ASGI: REST + WebSockets).
# Build context is the repository root so the shared game data can be copied in.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 SHARED_DIR=/app/shared
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY shared /app/shared
COPY backend /app/backend
RUN DJANGO_DEBUG=1 python manage.py collectstatic --noinput -v0 \
 && useradd --create-home --uid 1000 app && chown -R app /app
USER app
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=10 CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/health/')"
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py seed && daphne -b 0.0.0.0 -p 8000 worldquest.asgi:application"]
