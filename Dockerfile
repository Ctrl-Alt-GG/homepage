FROM nginxinc/nginx-unprivileged:1

LABEL org.opencontainers.image.description="Ctrl-Alt-GG brand homepage: program, location, FAQ, recap, and games, served as a static Hugo site by nginx."

# The image's default server, plus the site's own 404 pages.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 public/ /usr/share/nginx/html/

EXPOSE 8080
