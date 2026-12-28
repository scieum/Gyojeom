// The app and the downloadable SVG set share the same paths and palettes.
const GyoArt = (() => {
  const colors = {
    indigo: ['인디고', '#93c2ff', '#668fff', '#4c6ef5', '#384cd7'],
    mint: ['민트', '#a4f7df', '#52dec2', '#24c5a9', '#0a978b'],
    lilac: ['라일락', '#e1c9ff', '#bb95ff', '#9a70f5', '#7448d8'],
    coral: ['코랄', '#ffc9bd', '#ff9585', '#ff746d', '#df4758'],
    lemon: ['레몬', '#fff4a4', '#ffde59', '#ffc42f', '#ee9518'],
    sky: ['하늘', '#baf2ff', '#74d9ff', '#40baff', '#2586db'],
  };
  const poses = ['hello', 'upload', 'arrange', 'inspect', 'complete', 'export'];
  const body = 'M58 28C67 28 73 4 94 4C110 4 122 17 119 34C117 46 104 53 104 60C104 69 125 74 125 91C125 107 113 119 96 118C82 117 75 104 68 104C59 104 52 124 32 124C15 124 4 110 7 93C9 80 23 73 23 66C23 58 3 52 3 35C3 19 17 9 32 11C46 12 51 28 58 28Z';
  const ink = '#10132c';
  const star = (x, y, s, fill = '#ffbe35') =>
    `<g transform="translate(${x} ${y}) scale(${s})"><path class="gj-spark" fill="${fill}" d="M0-12Q2-2 10 0Q2 2 0 12Q-2 2-10 0Q-2-2 0-12"/></g>`;
  const paper = `<rect x="-28" y="-32" width="56" height="64" rx="8" fill="#fff" stroke="#c0d1ed" stroke-width="2.5"/>
    <rect x="-19" y="-21" width="38" height="9" rx="3" fill="#27ba91"/>
    <path d="M-18-3H18M-18 8H18M-18 19H18M-6-3V19M6-3V19" fill="none" stroke="#a3d7c9" stroke-width="3"/>`;
  let serial = 0;
  function draw(pose, color = 'indigo') {
    const [, light, mid, base, dark] = colors[color];
    const id = 'gyo' + ++serial;
    const paint = `url(#${id})`;
    const hand = (x, y, angle) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="14" fill="${paint}" transform="rotate(${angle} ${x} ${y})"/>`;
    const face = `<g transform="rotate(-8 64 64)">
      <rect class="gj-eye" fill="${ink}" x="40" y="49" width="14" height="29" rx="7"/>
      <path d="M75 55L89 64L75 73" fill="none" stroke="${ink}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`;
    const icon = `<path fill="${paint}" d="${body}"/>${face}`;
    const scene = {
      hello: () => `${star(20,53,.9)}${star(33,35,.45,mid)}
        <g class="gj-arm"><path d="M125 83Q169 87 171 54" fill="none" stroke="${base}" stroke-width="12" stroke-linecap="round"/>
        <g class="gj-wave"><g transform="rotate(19 171 49)" fill="${paint}"><path d="M155 48Q151 38 156 37Q160 36 163 42V31Q164 25 169 28L171 40L175 29Q179 25 182 31L179 44Q186 36 189 42C190 48 181 64 170 64Q160 64 155 48Z"/></g>
        <path d="M146 36L141 29M155 23L153 16" fill="none" stroke="${mid}" stroke-width="4" stroke-linecap="round"/></g></g>`,
      upload: () => `${star(162,37,.85)}<g class="gj-paper"><g transform="translate(119 125) rotate(10)">${paper}</g>${hand(90,125,-35)}${hand(149,122,40)}</g>`,
      arrange: () => `<g class="gj-block"><g transform="rotate(10 158 79)"><rect x="141" y="63" width="34" height="30" rx="8" fill="#ffbd45"/>${hand(139,68,50)}</g></g>
        <rect class="gj-first" x="109" y="112" width="37" height="32" rx="8" fill="#9f86ff"/><rect class="gj-second" x="150" y="112" width="37" height="32" rx="8" fill="#47d6b2"/>
        <path class="gj-arrow" d="M164 97V105M159 101L164 106L169 101" fill="none" stroke="#65718b" stroke-width="3" stroke-linecap="round"/>`,
      inspect: () => `<g class="gj-search"><g transform="rotate(-10 82 88)">
        <path d="M63 106L39 130" stroke="${ink}" stroke-width="12" stroke-linecap="round"/>
        <circle cx="82" cy="88" r="26" fill="#eaf8ff" fill-opacity=".23" stroke="${ink}" stroke-width="7"/>
        <path d="M65 86Q66 76 75 72" stroke="white" fill="none" stroke-width="4" stroke-linecap="round"/></g>${hand(54,119,36)}</g>${star(164,49,.85)}`,
      complete: () => `${star(27,46,1.15)}${star(165,35,.85,mid)}${star(144,17,.55)}
        <g class="gj-badge"><circle cx="146" cy="116" r="32" fill="#16b88c" stroke="white" stroke-width="5"/>
        <path class="gj-check" d="M132 116L142 126L161 105" fill="none" stroke="white" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></g>`,
      export: () => `<g class="gj-folder"><g transform="translate(127 124) rotate(-7)">
        <path d="M-43 24V-21Q-43-28-36-28H-14L-6-20H36Q42-20 42-13V24Z" fill="#ee9727"/>
        <g transform="scale(.86)">${paper}</g>
        <rect x="-43" y="-7" width="86" height="39" rx="7" fill="#ffcd5c"/>
        <path d="M-11 12H11M3 4L11 12L3 20" fill="none" stroke="#935814" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>${hand(85,122,-32)}${hand(169,116,36)}</g>`,
    };
    const isIcon = pose === 'icon';
    const frame = isIcon ? '128 128' : '200 168';
    const x = pose === 'arrange' || pose === 'hello' ? 25 : 36;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame}" aria-hidden="true">
      <defs><radialGradient id="${id}" cx=".32" cy=".24" r=".81">
      <stop stop-color="${light}"/><stop offset=".52" stop-color="${mid}"/><stop offset=".82" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/>
      </radialGradient></defs>
      ${isIcon ? icon : `<ellipse cx="101" cy="153" rx="60" ry="5" fill="#192451" opacity=".07"/>
        <g class="gj-body"><g transform="translate(${x} 18)">${icon}</g></g>${scene[pose]()}`}</svg>`;
  }
  return { colors, poses, draw };
})();
if (typeof module !== 'undefined') module.exports = GyoArt;
