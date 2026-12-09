# Railway (or any container host): serves the built site with Caddy on $PORT
FROM caddy:2-alpine
COPY dist/qatra-site/index.html dist/qatra-site/og-image.png /srv/
CMD ["sh", "-c", "caddy file-server --root /srv --listen :${PORT:-8080}"]
