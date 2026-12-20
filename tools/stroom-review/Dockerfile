# The judge of Stroom's wall joins. Build it from this folder, never from the source under review:
#   docker build --pull=false --network none -t stroom-review:local tools/stroom-review
# The base must already be on this machine and hold node (22.13 or newer) and python3 (3.9 or newer). Nothing is installed here.
ARG BASE_IMAGE=node:22-bookworm
FROM ${BASE_IMAGE}
COPY check.py engine.mjs cases.json /review/
RUN chmod 0555 /review && chmod 0444 /review/* \
 && python3 -c 'import sys; assert sys.version_info >= (3, 9)' \
 && node -e 'const [a, b] = process.versions.node.split(".").map(Number); if (a < 22 || (a === 22 && b < 13)) throw new Error("node 22.13 or newer is needed")'
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["python3", "-I", "-B", "/review/check.py"]
