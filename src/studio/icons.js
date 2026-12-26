// icons.js: Stroom's own icons, on a 24 x 24 grid. They follow the rule of an architect's drawing:
//   c  cut       what the plane passes through: the heavier line            s  seen    what lies beyond it: the lighter line
//   f  poché     the cut part filled in, shown only while the tool is on     d  hidden  dashed: overhead, a limit, an axis
// So "on" is drawn the way a solid wall is drawn, and colour is never needed to tell it. No boxes around anything, no text inside.
const A = (name, o) => [name, o];
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
export const ICONS = Object.fromEntries([
  // selection
  A('select', { t: 'Select', c: 'M6 3.6 18.4 12.2 12.6 13.3 9.6 18.6z', f: 1 }),
  A('multi', { t: 'Select several', c: 'M3.6 7.2 13.6 14 9 14.9 6.6 19.2z', s: 'M9.4 3.4 20.4 10.8 15.6 11.7', f: 1 }),
  A('box', { t: 'Box select', d: 'M3.5 3.5h13v13h-13z', c: 'M12.4 12.2 21 18 16.9 18.7 14.8 22.2z', f: 1 }),
  // walls, in plan
  A('wall', { t: 'Straight wall', c: 'M3.2 17.2 17.2 3.2 20.8 6.8 6.8 20.8z', f: 1 }),
  A('arc', { t: 'Curved wall', c: 'M3.5 20.5A17 17 0 0 1 20.5 3.5v5A12 12 0 0 0 8.5 20.5z', f: 1 }),
  A('spline', { t: 'Curve through points', c: 'M2.8 15.4C4.8 6.6 10 5.4 13.2 10.6c1.8 3 4.2 2.2 5.2-2.2l3.3 1.2C20 17.2 14.4 18.4 10.8 12.6 8.9 9.5 7 11 6.1 16.2z', s: `${circ(4.4, 19.4, 1.1)}${circ(20.1, 5.2, 1.1)}`, f: 1 }),
  A('curtain', { t: 'Curtain wall', c: 'M2.5 9h3.5v6h-3.5zM10.25 9h3.5v6h-3.5zM18 9h3.5v6h-3.5z', s: 'M6 10.7h4.25M6 13.3h4.25M13.75 10.7H18M13.75 13.3H18', f: 1 }),
  A('partition', { t: 'Partition', c: 'M2.5 9.5h19M2.5 14.5h19', s: 'M6 9.5v5M10 9.5v5M14 9.5v5M18 9.5v5', f: 'M2.5 9.5h19v5h-19z' }),
  // openings
  A('door', { t: 'Door', c: 'M2.5 17h3.5v3.5h-3.5zM18 17h3.5v3.5h-3.5zM6 17V5', s: 'M6 5a12 12 0 0 1 12 12', f: 'M2.5 17h3.5v3.5h-3.5zM18 17h3.5v3.5h-3.5z' }),
  A('film', { t: 'Film', c: 'M2.8 7h11.4v10H2.8z', s: 'M14.2 11.2 21 7.6v8.8l-6.8-3.6', f: 'M2.8 7h11.4v10H2.8z' }),
  A('window', { t: 'Window', c: 'M2.5 9h4v6h-4zM17.5 9h4v6h-4z', s: 'M6.5 10.8h11M6.5 13.2h11', f: 'M2.5 9h4v6h-4zM17.5 9h4v6h-4z' }),
  A('arch', { t: 'Arched opening', c: 'M2.5 20.5h4V11a5.5 5.5 0 0 1 11 0v9.5h4', s: 'M4 11h2.5M17.5 11H20M12 2.5v1.2', f: 'M6.5 20.5V11a5.5 5.5 0 0 1 11 0v9.5z' }),
  A('circle', { t: 'Circular opening', c: circ(12, 12, 6), s: 'M12 2.5V4M12 20v1.5M2.5 12H4M20 12h1.5', f: 1 }),
  A('custom', { t: 'Custom opening', c: 'M6 20.5v-7.3C6 8.8 10.4 8 12 3.8c1.6 4.2 6 5 6 9.4v7.3', s: 'M2.5 20.5h19M4.7 11.9h2.6v2.6H4.7zM16.7 11.9h2.6v2.6h-2.6z', f: 'M6 20.5v-7.3C6 8.8 10.4 8 12 3.8c1.6 4.2 6 5 6 9.4v7.3z' }),
  // structure
  A('column', { t: 'Column', c: 'M8.5 8.5h7v7h-7z', s: 'M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5', f: 1 }),
  A('frame', { t: 'Structure', c: 'M3.5 5h17v3.6h-17z', s: 'M6.5 8.6V20M17.5 8.6V20M4.5 20h4M15.500 20h4', f: 1 }),
  A('beam', { t: 'Beam', c: 'M5.5 3.5h13v3.3h-4.7v10.4h4.7v3.3h-13v-3.3h4.7V6.8H5.5z', f: 1 }),
  A('grid', { t: 'Structural grid', c: `${circ(8, 5, 2.4)}${circ(17, 5, 2.4)}`, s: 'M8 7.4v14M17 7.4v14M3 12h18.5M3 18h18.5', f: 1 }),
  // circulation
  A('stair', { t: 'Stair', c: 'M2.8 20.2h4.6v-4H12v-4h4.6v-4h4.6v12z', s: 'M4.5 11.6 14.4 3', f: 1 }),
  A('landing', { t: 'Landing', c: 'M2.8 20.5v-3.4h3.6v-3.4h9.8v-3.4h3.6V6.900h1.400v13.600z', s: 'M6.8 8.300h9M6.8 8.300l2-2M6.8 8.300l2 2M15.800 8.300l-2-2M15.800 8.300l-2 2', f: 1 }),
  A('ramp', { t: 'Ramp', c: 'M2.8 19.5 21.2 11.5v8z', s: 'M4.5 14 19.5 7.4M4.5 14v4M19.5 7.4v4', f: 1 }),
  A('closet', { t: 'Closet', c: 'M3.5 3.5h17v6.500h-10.500v10.500h-6.500z', s: 'M6.700 20V6.700H20M9.500 5v3.400M12.500 5v3.400M15.500 5v3.400M18.300 5v3.400M5 12.500h3.400M5 15.500h3.400M5 18.200h3.400', f: 1 }),
  A('lift', { t: 'Elevator', c: 'M4.5 3.5h15v14h-15z', s: 'M4.5 3.5 19.5 17.5M19.5 3.5 4.5 17.5', f: 'M7.5 19.6h9v1.8h-9z', k: 'M7.5 19.6h9v1.8h-9z' }),
  // floors
  A('slab', { t: 'Slab', c: 'M12 5.5 21 10.2 12 15 3 10.2z', s: 'M3 10.2v3.6l9 4.7 9-4.7v-3.6M12 15v3.5', f: 1 }),
  A('roof', { t: 'Roof', c: 'M2.5 13.5 12 5l9.5 8.5-2.2 2.3L12 9.3l-7.3 6.5z', s: 'M6.5 14.6v5.9h11v-5.9', f: 1 }),
  A('terrace', { t: 'Terrace', c: 'M2.5 16.5h19V20h-19z', s: 'M4.5 16.5V8h15v8.5M8.25 8v8.5M12 8v8.5M15.75 8v8.5', f: 1 }),
  A('void', { t: 'Void', c: 'M3.5 3.5h17v17h-17z', d: 'M3.5 3.5l17 17M20.5 3.5l-17 17', f: 'M3.5 3.5h17v17h-17zM6.5 6.5v11h11v-11z' }),
  // modification
  A('move', { t: 'Move', c: 'M12 3.2v17.6M3.2 12h17.6M9.4 5.8 12 3.2l2.6 2.6M9.4 18.2l2.6 2.6 2.6-2.6M5.8 9.4 3.2 12l2.6 2.6M18.2 9.4l2.6 2.6-2.6 2.6' }),
  A('rotate', { t: 'Rotate', c: 'M19.6 8.2A8.5 8.5 0 1 0 20.5 12M20.3 3.8v4.7h-4.7', s: 'M9 9h6v6H9z', f: 'M9 9h6v6H9z' }),
  A('mirror', { t: 'Mirror', c: 'M9.5 6v12L2.8 18z', s: 'M14.5 6v12l6.7 0z', d: 'M12 2.8v18.4', f: 'M9.5 6v12L2.8 18z' }),
  A('array', { t: 'Array', c: 'M2.5 19v-7.5a2.3 2.3 0 0 1 4.6 0V19', s: 'M9.7 19v-7.5a2.3 2.3 0 0 1 4.6 0V19M16.9 19v-7.5a2.3 2.3 0 0 1 4.6 0V19M2.5 5h19M2.5 3.5v3M12 3.5v3M21.5 3.5v3', f: 'M2.5 19v-7.5a2.3 2.3 0 0 1 4.6 0V19z' }),
  A('inset', { t: 'Inset', c: 'M8 8h8v8H8z', s: 'M3.5 3.5h17v17h-17zM5.3 5.3l1.5 1.5M18.7 5.3l-1.5 1.5M5.3 18.7l1.5-1.5M18.7 18.7l-1.5-1.5', f: 1 }),
  A('offset', { t: 'Offset', c: 'M3.5 20.5V11A7.5 7.5 0 0 1 11 3.5h9.5', s: 'M10 20.5v-7a3.5 3.5 0 0 1 3.5-3.5h7M5.4 5.4l4 4' }),
  // views
  A('plan', { t: 'Plan', c: 'M10 20.5H3.5v-17h17v17H17', s: 'M3.5 11.5h7.5M17 20.5a7 7 0 0 0-7-7v7', f: 'M3.5 3.5h17v17H17v-2h1.5v-13h-13v5H11v2H5.5v6H10v2H3.5z' }),
  A('elevation', { t: 'Elevation', c: 'M2.5 20.5h19', s: 'M4.5 20.5V6h15v14.5M7.5 9.5h2.5v3H7.5zM14 9.5h2.5v3H14zM10 20.5v-3.5a2 2 0 0 1 4 0v3.5', f: 'M2.5 19.5h19v2h-19z' }),
  A('section', { t: 'Section', c: 'M2.5 20.5H5V9.2L12 3.5l7 5.7v11.3h2.5M5 13.5h14', s: 'M9 20.5v-4h2.5v4M14.5 10.5h1.5', f: 'M5 20.5V9.2L12 3.5l7 5.7v11.3h-2v-5H7v5zM7 12.5h10v-2.3l-5-4.1-5 4.1z' }),
  A('axon', { t: 'Axonometric', c: 'M12 3 20 7.5v9L12 21l-8-4.5v-9z', s: 'M4 7.5l8 4.5 8-4.5M12 12v9', f: 'M12 3 20 7.5 12 12 4 7.5z' }),
  A('persp', { t: 'Perspective', c: 'M3.5 4.5 12 8v8l-8.5 3.5z', s: 'M12 8l9.5 4-9.5 4M3.5 12h18', f: 1 }),
  // analysis
  A('sun', { t: 'Sun', c: circ(12, 12, 4), s: 'M12 2.5v2.7M12 18.8v2.7M2.5 12h2.7M18.8 12h2.7M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9', f: 1 }),
  A('daylight', { t: 'Daylight', c: 'M4.5 2.5V7M4.5 14.5v6h17', s: 'M4.5 7v7.5M4.5 7 18 20.5M4.5 14.5l6 6M4.5 10.7l9.8 9.8', f: 'M4.5 7 18 20.5h-7.5l-6-6z' }),
  A('sight', { t: 'Sightlines', c: circ(5, 12, 2), s: 'M6.8 11 20.5 4.5M6.8 13l13.7 6.5', d: 'M18.2 6.2a14 14 0 0 1 0 11.6', f: 1 }),
  A('walk', { t: 'Circulation', c: 'M15 3.5h4.5V8', s: circ(5, 18.5, 1.8), d: 'M7 18.5c6.5 0 1.5-7.5 6-9.5 2.5-1.2 3.8-2.5 6-5', f: circ(5, 18.5, 1.8) }),
  A('clear', { t: 'Clearance', c: 'M3.5 3.5h17v5h-17z', s: 'M12 10.5v8M9.8 12.6 12 10.5l2.2 2.1M9.8 16.6l2.2 2.1 2.2-2.1', d: 'M3.5 8.5v12h17v-12', f: 1 }),
  // furniture, in plan
  A('bed', { t: 'Bed', c: 'M5 3.5h14v17H5z', s: 'M7.2 5.5h3.8v3H7.2zM13 5.5h3.8v3H13zM5 11h14', f: 'M5 11h14v9.5H5z' }),
  A('chair', { t: 'Chair', c: 'M7 9.5h10v8a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z', s: 'M5 9.5C5 2.8 19 2.8 19 9.5', f: 1 }),
  A('table', { t: 'Table', c: circ(12, 12, 5), s: 'M9 4.7c1-1.7 5-1.7 6 0M9 19.3c1 1.7 5 1.7 6 0M4.7 9c-1.7 1-1.7 5 0 6M19.3 9c1.7 1 1.7 5 0 6', f: 1 }),
  A('sofa', { t: 'Sofa', c: 'M4.5 6h15a2 2 0 0 1 2 2v10h-4v-7.5h-11V18h-4V8a2 2 0 0 1 2-2z', s: 'M6.5 18h11M12 10.5V18', f: 1 }),
  A('desk', { t: 'Desk', c: 'M2.5 4.5h19v7.5h-19z', s: 'M8.5 7h7M8 20.5v-3a4 4 0 0 1 8 0v3', f: 1 }),
  A('storage', { t: 'Storage', c: 'M3 6.5h18v11H3z', s: 'M3 12h18M7 9l1 6M11 9l.3 6M15 9l-.4 6M18.3 9l-.8 6', f: 'M3 15.5h18v2H3z' }),
  // documentation
  A('dims', { t: 'Dimensions', c: 'M4 14.5l3-5M17 14.5l3-5', s: 'M2.5 12h19M5.5 5.5v13M18.5 5.5v13' }),
  A('note', { t: 'Annotation', c: 'M3.5 20.5 10 11.5h11M3.5 20.5l.6-4.2M3.5 20.5l3.8-1.9', s: 'M11 8h8M11 4.5h10' }),
  A('print', { t: 'Print', c: 'M3.5 9h17v8h-3.500v-3h-10v3H3.500z', s: 'M7 9V3.500h10V9M7 14v6.500h10V14M9.500 16.500h5M9.500 18.500h5', f: 'M3.5 9h17v8h-3.500v-3h-10v3H3.500z' }),
  A('sheet', { t: 'Sheet', c: 'M3.5 4h17v16h-17z', s: 'M14.5 4v16M6 7h6v6H6zM6 10.5h3M16.5 16.5h2M16.5 14h2', f: 'M14.5 4h6v16h-6z' }),
  A('export', { t: 'Export', c: 'M12 14.5v-11M8.2 7.3 12 3.5l3.8 3.8', s: 'M4 12.5v8h16v-8' }),
  // site
  A('boundary', { t: 'Site boundary', d: 'M4.5 7.5 16 4l4 10.5-7.5 5.5-8-3z', c: `${circ(4.5, 7.5, 1.3)}${circ(16, 4, 1.3)}${circ(20, 14.5, 1.3)}${circ(12.5, 20, 1.3)}${circ(4.5, 17, 1.3)}`, f: 1 }),
  A('tree', { t: 'Vegetation', c: 'M12 3.2c2.2-.9 4.3.4 4.6 2.5 2.2.2 3.6 2.2 3 4.2 1.6 1.4 1.4 3.9-.3 5 .2 2.2-1.6 3.9-3.7 3.6-1 1.9-3.4 2.5-5.1 1.3-2 .9-4.2-.2-4.7-2.2-2.1-.4-3.3-2.5-2.5-4.4-1.4-1.6-1-4 .9-5 0-2.2 1.9-3.8 4-3.4.8-1 2.4-1.9 3.8-1.6z', s: 'M12 12l3.5-4M12 12l4.2 2M12 12l-1 4.8M12 12l-4.5 1M12 12 9 7.8', f: circ(12, 12, 1.6) }),
  A('north', { t: 'Orientation', c: 'M12 2.8 17 20 12 16.5 7 20z', s: 'M12 2.8V16.5', f: 'M12 2.8 17 20 12 16.5z' }),
  A('terrain', { t: 'Terrain', concept: true, c: 'M2.5 16.5C6 16.5 7.5 7.5 12 7.5s5.5 5.5 9.5 5.5', s: 'M4 20.5l2.5-3M9 20.5l5-8M14 20.5l4.5-6M19 20.5l2-2.5', f: 'M2.5 16.5C6 16.5 7.5 7.5 12 7.5s5.5 5.5 9.5 5.5V15.5c-4.5 0-5.5-5.5-9.5-5.5S7 19 2.5 19z' }),
  A('contours', { t: 'Contours', concept: true, c: 'M9 12.5c-.6-2 1.3-3.8 3.5-3.3s3.6 2.5 2.3 4-5 1.6-5.8-.7z', s: 'M5.8 13.2C4.5 9.2 8 5.7 12.5 6.2s7 4.7 5 8-10 4-11.7-1M3 14C1.5 7.5 6.5 2.8 13 3.2S23 10 20 15.5 5.5 21.5 3 14z', f: 1 }),
  // the interface's own verbs
  A('undo', { t: 'Undo', c: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3' }), A('redo', { t: 'Redo', c: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3' }),
  A('search', { t: 'Search', c: `${circ(10.5, 10.5, 6)}M15 15l5.5 5.5` }), A('close', { t: 'Close', c: 'M6 6l12 12M18 6 6 18' }), A('ok', { t: 'Keep', c: 'M4.5 12.8 9.8 18 19.5 6.5' }),
  A('star', { t: 'Favorite', c: 'M12 3.8l2.5 5.3 5.8.7-4.3 4 1.2 5.7L12 16.6l-5.2 2.9L8 13.8l-4.3-4 5.8-.7z', f: 1 }), A('pin', { t: 'Pin', c: 'M8.5 3.5h7l-1 6.5 3 3.5h-11l3-3.5z', s: 'M12 13.5v7', f: 1 }),
  A('match', { t: 'Match another opening', c: 'M14.5 5.2l4.3 4.3M16 3.7a2.4 2.4 0 0 1 4.3 4.3l-2.6 2.6-4.3-4.3z', s: 'M14.3 7.4 5 16.7l-1 3.3 3.3-1 9.3-9.3', f: 'M16 3.7a2.4 2.4 0 0 1 4.3 4.3l-2.6 2.6-4.3-4.3z' }),
  A('one', { t: 'Only this one', c: 'M9 18.5V11a3 3 0 0 1 6 0v7.5', s: 'M2.5 18.5h19', d: 'M2.5 15v-3a2 2 0 0 1 3.5-1.3M21.5 15v-3a2 2 0 0 0-3.5-1.3', f: 'M9 18.5V11a3 3 0 0 1 6 0v7.5z' }), A('all', { t: 'The whole row', c: 'M3 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5M9.8 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5M16.6 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5', s: 'M1.5 18.5h21', f: 'M3 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5zM9.8 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5zM16.6 18.5V12a2.2 2.2 0 0 1 4.4 0v6.5z' }),
  A('ends-half', { t: 'Half a gap at the ends', c: 'M2.5 4v16M21.5 4v16', s: 'M5 18V9h4.5v9M14.5 18V9H19v9', f: 'M5 18V9h4.5v9zM14.5 18V9H19v9z' }), A('ends-full', { t: 'A whole gap at the ends', c: 'M2.5 4v16M21.5 4v16', s: 'M6.8 18V9h3.6v9M13.6 18V9h3.6v9', f: 'M6.8 18V9h3.6v9zM13.6 18V9h3.6v9z' }), A('ends-none', { t: 'No gap at the ends', c: 'M2.5 4v16M21.5 4v16', s: 'M2.5 18V9H8v9M16 18V9h5.5v9', f: 'M2.5 18V9H8v9zM16 18V9h5.5v9z' }),
  A('glazed', { t: 'Glazed', c: 'M5 20.5V11a7 7 0 0 1 14 0v9.5z', s: 'M12 4v16.5M5 11h14M7.5 17l2.5-2.5M14.5 17l2.5-2.5' }), A('empty', { t: 'Open, no glass', c: 'M5 20.5V11a7 7 0 0 1 14 0v9.5M2.5 20.5H5M19 20.5h2.5', f: 'M5 20.5V11a7 7 0 0 1 14 0v9.5z' }),
  A('front', { t: 'Put on top', c: 'M3.5 14.5 12 10l8.5 4.5L12 19z', s: 'M12 9.5V2.8M8.8 5.8 12 2.6l3.2 3.2', f: 1 }),
  A('copy', { t: 'Duplicate', c: 'M8.5 8.5h12v12h-12z', s: 'M15.5 5.5v-2h-12v12h2', f: 1 }), A('trash', { t: 'Delete', c: 'M5.5 7.5l1 13h11l1-13', s: 'M3.5 7.5h17M9 7.5V4h6v3.5M10 11v6M14 11v6' }), A('fit', { t: 'Fit the view', c: 'M3.5 8.5v-5h5M15.5 3.5h5v5M20.5 15.5v5h-5M8.5 20.5h-5v-5' }),
  A('night', { t: 'Dark drawing', c: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z', f: 1 }), A('tune', { t: 'Arrange', c: `${circ(8.5, 7, 2.2)}${circ(15.5, 17, 2.2)}`, s: 'M2.5 7h3.8M10.7 7h10.8M2.5 17h10.8M17.7 17h3.8', f: 1 }), A('more', { t: 'More', c: `${circ(5, 12, 1.2)}${circ(12, 12, 1.2)}${circ(19, 12, 1.2)}`, f: 1 }),
  A('cards', { t: 'Cards', c: 'M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7z', s: 'M3.5 13.5h7v7h-7zM13.5 13.5h7v7h-7z', f: 'M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7z' }), A('names', { t: 'Names and sizes', c: 'M3.5 5h17M3.5 10.5h11', s: 'M3.5 18h17M3.5 16v4M20.5 16v4' }), A('detail', { t: 'Detail', c: 'M4 4h16v16H4z', s: 'M7 7h10v10H7zM10 10h4v4h-4z' }),
]);
export const FAMILIES = [
  { k: 'selection', t: 'Selection', key: 'V', tools: ['select', 'multi', 'box'] }, { k: 'walls', t: 'Walls', key: 'W', tools: ['wall', 'arc', 'spline', 'curtain', 'partition'] }, { k: 'openings', t: 'Openings', key: 'O', tools: ['door', 'window', 'arch', 'circle', 'custom'] }, { k: 'structure', t: 'Structure', key: 'S', tools: ['column', 'beam', 'grid'] },
  { k: 'circulation', t: 'Circulation', key: 'T', tools: ['stair', 'ramp', 'lift'] }, { k: 'floors', t: 'Floors', key: 'B', tools: ['slab', 'roof', 'terrace', 'void'] }, { k: 'modify', t: 'Modify', key: 'M', tools: ['move', 'rotate', 'mirror', 'array', 'inset', 'offset'] }, { k: 'views', t: 'Views', key: 'E', tools: ['plan', 'elevation', 'section', 'axon', 'persp'] },
  { k: 'analysis', t: 'Analysis', key: 'L', tools: ['daylight', 'sun', 'sight', 'walk', 'clear'] }, { k: 'furniture', t: 'Furniture', key: 'P', tools: ['bed', 'chair', 'table', 'sofa', 'desk', 'storage'] }, { k: 'documents', t: 'Documentation', key: 'D', tools: ['dims', 'note', 'sheet', 'export'] }, { k: 'site', t: 'Site', key: 'G', tools: ['boundary', 'tree', 'north', 'terrain', 'contours'] },
];
// What each tool does in the lab. A tool that is not here is drawn as not available, and says so: nothing pretends to work.
export const LIVE = { select: 'tool', wall: 'tool', arc: 'tool', rotate: 'act', mirror: 'act', plan: 'view', elevation: 'view', axon: 'view', arch: 'view', circle: 'view', custom: 'view', array: 'view', daylight: 'lens', sun: 'lens', walk: 'lens', bed: 'kind', chair: 'kind', table: 'kind', sofa: 'kind', desk: 'kind', storage: 'kind' };
export function icon(name, { size = 24, stroke = 1.6, cls = '' } = {}) {
  const i = ICONS[name]; if (!i) throw new Error(`No icon called ${name}`); const f = i.f === 1 ? i.c : i.f;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" style="--w:${stroke}" aria-hidden="true">${f ? `<path class="i-f" fill-rule="evenodd" d="${f}"/>` : ''}${i.s ? `<path class="i-s" d="${i.s}"/>` : ''}${i.d ? `<path class="i-d" d="${i.d}"/>` : ''}${i.c ? `<path class="i-c" d="${i.c}"/>` : ''}${i.k ? `<path class="i-c" d="${i.k}"/>` : ''}</svg>`;
}
export const nameOf = (n) => ICONS[n].t;
