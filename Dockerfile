FROM nginxinc/nginx-unprivileged:1

LABEL org.opencontainers.image.description="Ctrl-Alt-GG brand homepage: program, location, FAQ, recap, and games, served as a static Hugo site by nginx."

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 public/ /usr/share/nginx/html/

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsSo /dev/null http://127.0.0.1:8080/ || exit 1

EXPOSE 8080
