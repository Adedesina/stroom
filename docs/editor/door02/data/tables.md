# DOOR-02: raw IDs, stage by stage

Written by script from `*.ids.json`. Middle of each opening along its wall, inches. Door: width and way of opening. `*` has something of its own. A group member that is not standing is in brackets.

## slant, today

Wall wzy56mj. Removed: recc5ev-2. Changed by itself: n21atc7. Chair: fegon8o.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | n21atc7 230 (60, -1) |  |  |
| 1 | repeated to 3 | recc5ev-1 100 (60, -1), n21atc7 300 (60, -1), recc5ev-2 500 (60, -1) |  |  |
| 2 | the middle one changed by itself | recc5ev-1 100 (60, -1), n21atc7 300 (32, +1)*, recc5ev-2 500 (60, -1) |  |  |
| 3 | 2 tried and cancelled | recc5ev-1 100 (60, -1), n21atc7 300 (32, +1)*, recc5ev-2 500 (60, -1) |  | True |
| 4 | a chair grouped with recc5ev-2 | recc5ev-1 100 (60, -1), n21atc7 300 (32, +1)*, recc5ev-2 500 (60, -1) | recc5ev-2 + fegon8o |  |
| 5 | 2 in the row | recc5ev-1 150 (60, -1), n21atc7 450 (32, +1)* | (recc5ev-2) + fegon8o |  |
| 6 | true undo | recc5ev-1 100 (60, -1), n21atc7 300 (32, +1)*, recc5ev-2 500 (60, -1) | recc5ev-2 + fegon8o | True |
| 7 | true redo | recc5ev-1 150 (60, -1), n21atc7 450 (32, +1)* | (recc5ev-2) + fegon8o | True |
| 8 | saved and opened again; the chair clicked | recc5ev-1 150 (60, -1), n21atc7 450 (32, +1)* | (recc5ev-2) + fegon8o | True |
| 9 | 3 tried from n21atc7 and cancelled | recc5ev-1 150 (60, -1), n21atc7 450 (32, +1)* | (recc5ev-2) + fegon8o | True |
| 10 | 3 again, from recc5ev-1 | recc5ev-1 100 (60, -1), recc5ev-2 300 (60, -1), n21atc7 500 (32, +1)* | recc5ev-2 + fegon8o |  |
| 11 | the chair clicked, L pressed | recc5ev-1 100 (60, -1), recc5ev-2 300 (60, -1) locked, n21atc7 500 (32, +1)* | recc5ev-2 + fegon8o |  |
| 12 | the chair clicked, Delete pressed | recc5ev-1 100 (60, -1), n21atc7 500 (32, +1)* | (recc5ev-2) + fegon8o |  |
| 13 | undone | recc5ev-1 100 (60, -1), recc5ev-2 300 (60, -1), n21atc7 500 (32, +1)* | recc5ev-2 + fegon8o | True |
| 14 | back to 2 by undo | recc5ev-1 150 (60, -1), n21atc7 450 (32, +1)* | (recc5ev-2) + fegon8o | True |
| 15 | back to the first 3 by undo | recc5ev-1 100 (60, -1), n21atc7 300 (32, +1)*, recc5ev-2 500 (60, -1) | recc5ev-2 + fegon8o | True |
| 16 | forward to the last 3 by redo | recc5ev-1 100 (60, -1), recc5ev-2 300 (60, -1), n21atc7 500 (32, +1)* | recc5ev-2 + fegon8o | True |
| 17 | recc5ev-2 turned by itself, saved, opened again | recc5ev-1 100 (60, -1), recc5ev-2 300 (60, +1)*, n21atc7 500 (32, +1)* | recc5ev-2 + fegon8o | True |
| 18 | 4 in the row | recc5ev-1 75 (60, -1), recc5ev-3 225 (60, -1), recc5ev-2 375 (60, +1)*, n21atc7 525 (32, +1)* | recc5ev-2 + fegon8o |  |
| 19 | saved, opened again | recc5ev-1 75 (60, -1), recc5ev-3 225 (60, -1), recc5ev-2 375 (60, +1)*, n21atc7 525 (32, +1)* | recc5ev-2 + fegon8o | True |

## back, today

Wall w6clxb7. Removed: ro6yu0c-2. Changed by itself: nepe3mt. Chair: fjhb9ms.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | nwkytaf 58.5, nepe3mt 443.5 (36, +1), nde27ai 678.5 |  |  |
| 1 | repeated to 3 | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (36, +1), ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 |  |  |
| 2 | the middle one changed by itself | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 |  |  |
| 3 | 2 tried and cancelled | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 |  | True |
| 4 | a chair grouped with ro6yu0c-2 | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 | ro6yu0c-2 + fjhb9ms |  |
| 5 | 2 in the row | nwkytaf 58.5, ro6yu0c-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms |  |
| 6 | true undo | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |
| 7 | true redo | nwkytaf 58.5, ro6yu0c-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms | True |
| 8 | saved and opened again; the chair clicked | nwkytaf 58.5, ro6yu0c-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms | True |
| 9 | 3 tried from nepe3mt and cancelled | nwkytaf 58.5, ro6yu0c-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms | True |
| 10 | 3 again, from ro6yu0c-1 | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), ro6yu0c-2 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms |  |
| 11 | the chair clicked, L pressed | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), ro6yu0c-2 360 (36, +1) locked, nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms |  |
| 12 | the chair clicked, Delete pressed | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms |  |
| 13 | undone | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), ro6yu0c-2 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |
| 14 | back to 2 by undo | nwkytaf 58.5, ro6yu0c-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (ro6yu0c-2) + fjhb9ms | True |
| 15 | back to the first 3 by undo | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, ro6yu0c-2 601.5 (36, +1), nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |
| 16 | forward to the last 3 by redo | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), ro6yu0c-2 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |
| 17 | ro6yu0c-2 turned by itself, saved, opened again | nwkytaf 58.5, ro6yu0c-1 118.5 (36, +1), ro6yu0c-2 360 (36, -1)*, nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |
| 18 | 4 in the row | nwkytaf 58.5, ro6yu0c-1 109.5 (36, +1), ro6yu0c-2 280.167 (36, -1)*, ro6yu0c-3 450.833 (36, +1), nepe3mt 621.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms |  |
| 19 | saved, opened again | nwkytaf 58.5, ro6yu0c-1 109.5 (36, +1), ro6yu0c-2 280.167 (36, -1)*, ro6yu0c-3 450.833 (36, +1), nepe3mt 621.5 (32, -1)*, nde27ai 678.5 | ro6yu0c-2 + fjhb9ms | True |

## block, today

Wall wwnes80. Removed: rg964dq-2. Changed by itself: rg964dq-1. Chair: fsmotqk.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | n1qg27m 134.5 (72, +1) |  |  |
| 1 | repeated to 3 | n1qg27m 78.5 (72, +1), rg964dq-1 240 (72, +1), rg964dq-2 401.5 (72, +1) |  |  |
| 2 | the middle one changed by itself | n1qg27m 78.5 (72, +1), rg964dq-1 240 (32, -1)*, rg964dq-2 401.5 (72, +1) |  |  |
| 3 | 2 tried and cancelled | n1qg27m 78.5 (72, +1), rg964dq-1 240 (32, -1)*, rg964dq-2 401.5 (72, +1) |  | True |
| 4 | a chair grouped with rg964dq-2 | n1qg27m 78.5 (72, +1), rg964dq-1 240 (32, -1)*, rg964dq-2 401.5 (72, +1) | rg964dq-2 + fsmotqk |  |
| 5 | 2 in the row | n1qg27m 114.75 (72, +1), rg964dq-1 361.125 (32, -1)* | (rg964dq-2) + fsmotqk |  |
| 6 | true undo | n1qg27m 78.5 (72, +1), rg964dq-1 240 (32, -1)*, rg964dq-2 401.5 (72, +1) | rg964dq-2 + fsmotqk | True |
| 7 | true redo | n1qg27m 114.75 (72, +1), rg964dq-1 361.125 (32, -1)* | (rg964dq-2) + fsmotqk | True |
| 8 | saved and opened again; the chair clicked | n1qg27m 114.75 (72, +1), rg964dq-1 361.125 (32, -1)* | (rg964dq-2) + fsmotqk | True |
| 9 | 3 tried from rg964dq-1 and cancelled | n1qg27m 114.75 (72, +1), rg964dq-1 361.125 (32, -1)* | (rg964dq-2) + fsmotqk | True |
| 10 | 3 again, from n1qg27m | n1qg27m 78.5 (72, +1), rg964dq-2 240 (72, +1), rg964dq-1 401.5 (32, -1)* | rg964dq-2 + fsmotqk |  |
| 11 | the chair clicked, L pressed | n1qg27m 78.5 (72, +1), rg964dq-2 240 (72, +1) locked, rg964dq-1 401.5 (32, -1)* | rg964dq-2 + fsmotqk |  |
| 12 | the chair clicked, Delete pressed | n1qg27m 78.5 (72, +1), rg964dq-1 401.5 (32, -1)* | (rg964dq-2) + fsmotqk |  |
| 13 | undone | n1qg27m 78.5 (72, +1), rg964dq-2 240 (72, +1), rg964dq-1 401.5 (32, -1)* | rg964dq-2 + fsmotqk | True |
| 14 | back to 2 by undo | n1qg27m 114.75 (72, +1), rg964dq-1 361.125 (32, -1)* | (rg964dq-2) + fsmotqk | True |
| 15 | back to the first 3 by undo | n1qg27m 78.5 (72, +1), rg964dq-1 240 (32, -1)*, rg964dq-2 401.5 (72, +1) | rg964dq-2 + fsmotqk | True |
| 16 | forward to the last 3 by redo | n1qg27m 78.5 (72, +1), rg964dq-2 240 (72, +1), rg964dq-1 401.5 (32, -1)* | rg964dq-2 + fsmotqk | True |
| 17 | rg964dq-2 turned by itself, saved, opened again | n1qg27m 78.5 (72, +1), rg964dq-2 240 (72, -1)*, rg964dq-1 401.5 (32, -1)* | rg964dq-2 + fsmotqk | True |
| 18 | 4 in the row | n1qg27m 87 (72, +1), rg964dq-2 203.25 (72, -1)*, rg964dq-3 319.5 (72, +1), rg964dq-1 435.75 (32, -1)* | rg964dq-2 + fsmotqk |  |
| 19 | saved, opened again | n1qg27m 87 (72, +1), rg964dq-2 203.25 (72, -1)*, rg964dq-3 319.5 (72, +1), rg964dq-1 435.75 (32, -1)* | rg964dq-2 + fsmotqk | True |

## shop-windows, today

Wall w7hacnz. 

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688 |  |  |
| 1 | rmdnxc1-3 changed by itself | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* |  |  |
| 2 | a chair grouped with rmdnxc1-3 | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* | rmdnxc1-3 + f5c3yfi |  |
| 3 | 3 in the row | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + f5c3yfi |  |
| 4 | true undo | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* | rmdnxc1-3 + f5c3yfi | True |
| 5 | true redo | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + f5c3yfi | True |
| 6 | 4 again, from another one | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* | rmdnxc1-3 + f5c3yfi | True |
| 7 | undone | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + f5c3yfi | True |
| 8 | 5 in the row, from another one | rmdnxc1-1 98.88, n77sn4l 179 (38, -1), rmdnxc1-4 239, nr75ec3 379.12, rmdnxc1-5 519.24, rmdnxc1-2 659.36 | (rmdnxc1-3) + f5c3yfi |  |

## slant-gone, today

Wall wzy56mj. 

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | repeated to 3 | rq1xadq-1 100 (60, -1), n21atc7 300 (60, -1), rq1xadq-2 500 (60, -1) |  |  |
| 1 | rq1xadq-2 deleted by hand | rq1xadq-1 100 (60, -1), n21atc7 300 (60, -1) |  |  |
| 2 | 2 asked for, 2 there | rq1xadq-1 150 (60, -1), n21atc7 450 (60, -1) |  |  |
| 3 | 3 asked for, 2 there | rq1xadq-1 100 (60, -1), n21atc7 500 (60, -1) |  |  |
| 4 | 4 asked for, 3 there | rq1xadq-1 75 (60, -1), rq1xadq-3 225 (60, -1), n21atc7 525 (60, -1) |  |  |

## slant, fresh IDs (comparison copy)

Wall wzy56mj. Removed: rmzhihh-2. Changed by itself: n21atc7. Chair: fv6rcmv.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | n21atc7 230 (60, -1) |  |  |
| 1 | repeated to 3 | rmzhihh-1 100 (60, -1), n21atc7 300 (60, -1), rmzhihh-2 500 (60, -1) |  |  |
| 2 | the middle one changed by itself | rmzhihh-1 100 (60, -1), n21atc7 300 (32, +1)*, rmzhihh-2 500 (60, -1) |  |  |
| 3 | 2 tried and cancelled | rmzhihh-1 100 (60, -1), n21atc7 300 (32, +1)*, rmzhihh-2 500 (60, -1) |  | True |
| 4 | a chair grouped with rmzhihh-2 | rmzhihh-1 100 (60, -1), n21atc7 300 (32, +1)*, rmzhihh-2 500 (60, -1) | rmzhihh-2 + fv6rcmv |  |
| 5 | 2 in the row | rmzhihh-1 150 (60, -1), n21atc7 450 (32, +1)* | (rmzhihh-2) + fv6rcmv |  |
| 6 | true undo | rmzhihh-1 100 (60, -1), n21atc7 300 (32, +1)*, rmzhihh-2 500 (60, -1) | rmzhihh-2 + fv6rcmv | True |
| 7 | true redo | rmzhihh-1 150 (60, -1), n21atc7 450 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 8 | saved and opened again; the chair clicked | rmzhihh-1 150 (60, -1), n21atc7 450 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 9 | 3 tried from n21atc7 and cancelled | rmzhihh-1 150 (60, -1), n21atc7 450 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 10 | 3 again, from rmzhihh-1 | rmzhihh-1 100 (60, -1), nadnte7 300 (60, -1), n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv |  |
| 11 | the chair clicked, L pressed | rmzhihh-1 100 (60, -1), nadnte7 300 (60, -1), n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv |  |
| 12 | the chair clicked, Delete pressed | rmzhihh-1 100 (60, -1), nadnte7 300 (60, -1), n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv |  |
| 13 | undone | rmzhihh-1 100 (60, -1), nadnte7 300 (60, -1), n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 14 | back to 2 by undo | rmzhihh-1 150 (60, -1), n21atc7 450 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 15 | back to the first 3 by undo | rmzhihh-1 100 (60, -1), n21atc7 300 (32, +1)*, rmzhihh-2 500 (60, -1) | rmzhihh-2 + fv6rcmv | True |
| 16 | forward to the last 3 by redo | rmzhihh-1 100 (60, -1), nadnte7 300 (60, -1), n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 17 | nadnte7 turned by itself, saved, opened again | rmzhihh-1 100 (60, -1), nadnte7 300 (60, +1)*, n21atc7 500 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |
| 18 | 4 in the row | rmzhihh-1 75 (60, -1), nvdkef3 225 (60, -1), nadnte7 375 (60, +1)*, n21atc7 525 (32, +1)* | (rmzhihh-2) + fv6rcmv |  |
| 19 | saved, opened again | rmzhihh-1 75 (60, -1), nvdkef3 225 (60, -1), nadnte7 375 (60, +1)*, n21atc7 525 (32, +1)* | (rmzhihh-2) + fv6rcmv | True |

## back, fresh IDs (comparison copy)

Wall w6clxb7. Removed: r0xsfq8-2. Changed by itself: nepe3mt. Chair: fgrg8ph.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | nwkytaf 58.5, nepe3mt 443.5 (36, +1), nde27ai 678.5 |  |  |
| 1 | repeated to 3 | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (36, +1), r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 |  |  |
| 2 | the middle one changed by itself | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 |  |  |
| 3 | 2 tried and cancelled | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 |  | True |
| 4 | a chair grouped with r0xsfq8-2 | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 | r0xsfq8-2 + fgrg8ph |  |
| 5 | 2 in the row | nwkytaf 58.5, r0xsfq8-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph |  |
| 6 | true undo | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 | r0xsfq8-2 + fgrg8ph | True |
| 7 | true redo | nwkytaf 58.5, r0xsfq8-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 8 | saved and opened again; the chair clicked | nwkytaf 58.5, r0xsfq8-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 9 | 3 tried from nepe3mt and cancelled | nwkytaf 58.5, r0xsfq8-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 10 | 3 again, from r0xsfq8-1 | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph |  |
| 11 | the chair clicked, L pressed | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph |  |
| 12 | the chair clicked, Delete pressed | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph |  |
| 13 | undone | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 14 | back to 2 by undo | nwkytaf 58.5, r0xsfq8-1 178.875 (36, +1), nepe3mt 541.125 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 15 | back to the first 3 by undo | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), nepe3mt 360 (32, -1)*, r0xsfq8-2 601.5 (36, +1), nde27ai 678.5 | r0xsfq8-2 + fgrg8ph | True |
| 16 | forward to the last 3 by redo | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, +1), nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 17 | ne40e2e turned by itself, saved, opened again | nwkytaf 58.5, r0xsfq8-1 118.5 (36, +1), ne40e2e 360 (36, -1)*, nepe3mt 601.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |
| 18 | 4 in the row | nwkytaf 58.5, r0xsfq8-1 109.5 (36, +1), ne40e2e 280.167 (36, -1)*, nwaypgs 450.833 (36, +1), nepe3mt 621.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph |  |
| 19 | saved, opened again | nwkytaf 58.5, r0xsfq8-1 109.5 (36, +1), ne40e2e 280.167 (36, -1)*, nwaypgs 450.833 (36, +1), nepe3mt 621.5 (32, -1)*, nde27ai 678.5 | (r0xsfq8-2) + fgrg8ph | True |

## block, fresh IDs (comparison copy)

Wall wwnes80. Removed: r3ey8mt-2. Changed by itself: r3ey8mt-1. Chair: ffzerfo.

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | n1qg27m 134.5 (72, +1) |  |  |
| 1 | repeated to 3 | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (72, +1), r3ey8mt-2 401.5 (72, +1) |  |  |
| 2 | the middle one changed by itself | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (32, -1)*, r3ey8mt-2 401.5 (72, +1) |  |  |
| 3 | 2 tried and cancelled | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (32, -1)*, r3ey8mt-2 401.5 (72, +1) |  | True |
| 4 | a chair grouped with r3ey8mt-2 | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (32, -1)*, r3ey8mt-2 401.5 (72, +1) | r3ey8mt-2 + ffzerfo |  |
| 5 | 2 in the row | n1qg27m 114.75 (72, +1), r3ey8mt-1 361.125 (32, -1)* | (r3ey8mt-2) + ffzerfo |  |
| 6 | true undo | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (32, -1)*, r3ey8mt-2 401.5 (72, +1) | r3ey8mt-2 + ffzerfo | True |
| 7 | true redo | n1qg27m 114.75 (72, +1), r3ey8mt-1 361.125 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 8 | saved and opened again; the chair clicked | n1qg27m 114.75 (72, +1), r3ey8mt-1 361.125 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 9 | 3 tried from r3ey8mt-1 and cancelled | n1qg27m 114.75 (72, +1), r3ey8mt-1 361.125 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 10 | 3 again, from n1qg27m | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, +1), r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo |  |
| 11 | the chair clicked, L pressed | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, +1), r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo |  |
| 12 | the chair clicked, Delete pressed | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, +1), r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo |  |
| 13 | undone | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, +1), r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 14 | back to 2 by undo | n1qg27m 114.75 (72, +1), r3ey8mt-1 361.125 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 15 | back to the first 3 by undo | n1qg27m 78.5 (72, +1), r3ey8mt-1 240 (32, -1)*, r3ey8mt-2 401.5 (72, +1) | r3ey8mt-2 + ffzerfo | True |
| 16 | forward to the last 3 by redo | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, +1), r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 17 | n5hjh3y turned by itself, saved, opened again | n1qg27m 78.5 (72, +1), n5hjh3y 240 (72, -1)*, r3ey8mt-1 401.5 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |
| 18 | 4 in the row | n1qg27m 87 (72, +1), n5hjh3y 203.25 (72, -1)*, nihr2rk 319.5 (72, +1), r3ey8mt-1 435.75 (32, -1)* | (r3ey8mt-2) + ffzerfo |  |
| 19 | saved, opened again | n1qg27m 87 (72, +1), n5hjh3y 203.25 (72, -1)*, nihr2rk 319.5 (72, +1), r3ey8mt-1 435.75 (32, -1)* | (r3ey8mt-2) + ffzerfo | True |

## shop-windows, fresh IDs (comparison copy)

Wall w7hacnz. 

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | start | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688 |  |  |
| 1 | rmdnxc1-3 changed by itself | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* |  |  |
| 2 | a chair grouped with rmdnxc1-3 | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* | rmdnxc1-3 + fsqkx82 |  |
| 3 | 3 in the row | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + fsqkx82 |  |
| 4 | true undo | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, rmdnxc1-3 631.688* | rmdnxc1-3 + fsqkx82 | True |
| 5 | true redo | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + fsqkx82 | True |
| 6 | 4 again, from another one | rmdnxc1-1 88.313, n77sn4l 179 (38, -1), nr75ec3 269.438, rmdnxc1-2 450.563, n1qarov 631.688 | (rmdnxc1-3) + fsqkx82 | True |
| 7 | undone | rmdnxc1-1 118.5, n77sn4l 179 (38, -1), nr75ec3 360, rmdnxc1-2 601.5 | (rmdnxc1-3) + fsqkx82 | True |
| 8 | 5 in the row, from another one | rmdnxc1-1 98.88, n77sn4l 179 (38, -1), ng61uaj 239, nr75ec3 379.12, nh83chp 519.24, rmdnxc1-2 659.36 | (rmdnxc1-3) + fsqkx82 |  |

## slant-gone, fresh IDs (comparison copy)

Wall wzy56mj. 

| | Step | Openings | Group | Exact |
|---|---|---|---|---|
| 0 | repeated to 3 | rq6tfl7-1 100 (60, -1), n21atc7 300 (60, -1), rq6tfl7-2 500 (60, -1) |  |  |
| 1 | rq6tfl7-2 deleted by hand | rq6tfl7-1 100 (60, -1), n21atc7 300 (60, -1) |  |  |
| 2 | 2 asked for, 2 there | rq6tfl7-1 150 (60, -1), n21atc7 450 (60, -1) |  |  |
| 3 | 3 asked for, 3 there | rq6tfl7-1 100 (60, -1), n271cgc 300 (60, -1), n21atc7 500 (60, -1) |  |  |
| 4 | 4 asked for, 4 there | rq6tfl7-1 75 (60, -1), n7rwzv8 225 (60, -1), n271cgc 375 (60, -1), n21atc7 525 (60, -1) |  |  |
