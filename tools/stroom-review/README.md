# stroom-review: does a change to the wall joins hold? (for an outside controller)

One container, no network, one verdict. The source under review is only read. The tests are in the image, so a change to the source cannot change them.

| Last line | Exit | Means |
|---|---|---|
| `STROOM_PASS` | 0 | all 14 drawings ran and all are right |
| `STROOM_JOIN_FAIL` | 1 | wall missing or held twice where walls overlap, or a column cut into; seen again in a second run; every control was right |
| `STROOM_FAIL` | 2 | another fault: wall in a door, a broken control, a changed drawing, wall where none was drawn, undo not exact |
| `STROOM_ERROR` | 3 | not judged: something missing, not shut in, timed out, or the check failed its own test |

Docker's own exit codes (125, 126, 127, 137) also mean not judged. Take the verdict from the exit code and the last line together.

## Run it
Build once, offline (the base image must already be there; another one can be named with `--build-arg BASE_IMAGE=`):
```bash
docker build --pull=false --network none -t stroom-review:local tools/stroom-review
```
A clean snapshot of a commit, in a new empty folder:
```bash
SNAP=$(mktemp -d) && git archive HEAD src vendor | tar -x -C "$SNAP" && chmod -R a+rX "$SNAP"
```
The check:
```bash
docker run --rm --pull never --network none --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 --memory 1g --cpus 2 --user 65534:65534 --tmpfs /tmp:rw,nosuid,nodev,noexec,size=64m,mode=1777 --mount type=bind,src="$SNAP",dst=/src,readonly stroom-review:local
```
It refuses to judge unless it finds itself shut in that way: user 65534, `/src` mounted read-only, `/review` not writable, `/tmp` writable, no capabilities, no way out to a
network, no Docker socket. It cannot see whether the snapshot is a clean commit: the controller has to make it from `git archive`.

## What it looks at
- **Nine overlaps**: seven with walls taken from the Sediment hotel (levels 3, 5, 6, 7 and 12), a ring of three, and a wall moved onto a column and undone.
- **Five controls**: plain walls with doors, two walls that must stay apart, a pinwheel, a thick wall that must stop at a thin one.
- Seven section lines along every wall, in plan and in the 3D solids above and through the doors, 1 mm limit. Doors must be clear over their whole width.
- Each run turns, mirrors and moves the drawings at random (the seed is printed), so answers cannot be learnt by heart.
- Before judging it checks itself on four planted faults, such as 5 mm of wall missing and a door filled in.

## What it does not look at
- The screen, saving to disk, IFC files, curved walls, glass, corners left open on the outside. `tests-walls.html`, `tests/e2e` and `tests/ifc` do most of that.
- **Known fault, left out of the cases (it fails today, before and after the join fix):** a door near the end of a thick column in line with its wall loses 170 mm in
  plan and 3D, although the column does not reach it (Sediment level 6, door `d39qda3`; level 7, `dqkrmz6` is alike). The IFC file cuts the same door at full width.
  Put `d39qda3` back into the level 6 column case once that is fixed.
- Which wall holds a shared piece, in the level 7 case: in some positions the thin wall takes 50.8 mm of the column. Nothing is open, so it is not judged.
- The source's code runs in a Node process that may only read its own work folder. Node calls that a seat belt, not a wall: the container is the wall.

`allowlist.json`: the files a join fix may touch, and the files this check really runs.

## Try the check itself
Without a container: right, wrong and hostile sources, each with the verdict it must get.
```bash
python3 tools/stroom-review/selftest.py --before 24f5aff
```
