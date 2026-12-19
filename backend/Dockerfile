FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m demo && mkdir /state && chown demo /state
COPY app /srv/app
COPY data/public.json data/*_manual.json /srv/data/
COPY data/evidence /srv/data/evidence
ENV DATABASE_URL=sqlite:////state/hustly.db PYTHONDONTWRITEBYTECODE=1
USER demo
CMD ["sh","-c","python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
