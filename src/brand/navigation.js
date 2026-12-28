// A 16px grid matches the sidebar in the second design.
const navIcon = (() => {
  const paths = {
    search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M10.6 10.6 14 14',
    plus: 'M8 3v10 M3 8h10',
    folder: 'M2 4.5Q2 3 3.5 3H6l1.5 1.5h5Q14 4.5 14 6v6q0 1.5-1.5 1.5h-9Q2 13.5 2 12z',
    school: 'M2 6.5 8 3l6 3.5 M3.5 7.3V13h9V7.3 M6.5 13v-3h3v3',
    curriculum: 'M2 2.5h12v11H2z M2 6h12 M6 6v7.5 M6 9.8h8',
    students: 'M10 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M2.5 13.5v-1a5 3 0 0 1 10 0v1 M12.5 3.5q3 2 0 4',
    promote: 'M2 13h3v-3h3V7h3V4h3 M3 7l5-5 M4 2h4v4',
    sections: 'M2 2.5h12v11H2z M6 3v10 M10 3v10',
    assign: 'M2 4h2.6c3.4 0 3.4 8 7 8H14 M12 10l2 2-2 2 M2 12h2.6q1.2 0 2-1.6 M9.4 5.6Q10.2 4 11.6 4H14 M12 2l2 2-2 2',
    timetable: 'M3.5 3H12.5Q14 3 14 4.5v8Q14 14 12.5 14h-9Q2 14 2 12.5v-8Q2 3 3.5 3Z M5 1.5v3 M11 1.5v3 M2 6.5h12 M5 10h2 M10 10h1',
    exam: 'M5 3H3v11h10V3h-2 M5.5 1.5h5v3h-5z M5.5 9l1.7 1.7 3.4-3.4',
    export: 'M8 2v8 M4.8 7L8 10.2 11.2 7 M2 10.5v2Q2 14 3.5 14h9q1.5 0 1.5-1.5v-2',
    versions: 'M2 3v3.5h3.5 M2.4 6.4a5.8 5.8 0 1 1 .6 5 M8 5v3.2l2 1.4',
    backup: 'M3 6h10v7.5H3z M2 2.5h12V6H2z M6.5 9h3',
    profile: 'M10.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M3 14v-.5a5 4 0 0 1 10 0v.5',
    ai: 'M7 2.5Q7.7 8 12.5 8.5Q7.7 9 7 14.5Q6.3 9 1.5 8.5Q6.3 8 7 2.5Z M12.5 1.5V5 M10.75 3.25h3.5',
    help: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8q-.8.3-.8 1.2v.4 M8 11.4v.2',
  };
  return key => `<svg class="gyo-nav-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
})();
