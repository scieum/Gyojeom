// 문의 (피그마 610:24889): 구글 설문으로 문의, 만든이와 다른 웹앱 소개.
// 화면은 주소를 넘기지 못하고 이름(form·unavi·labstock)만 넘긴다. 주소는 main.js의 app:openLink가 정해 둔다
const ASK = [
  ['기능 요청', '있으면 좋을 기능을 알려 주세요. 회신 이메일은 적지 않아도 돼요.'],
  ['사용 문의', '막힌 화면과 하던 일을 적어 주세요. 답변을 이메일로 보내 드려요.'],
];
const APPS = [
  ['unavi', 'U:NAVI', '2028 대입 진학 길잡이예요.\n성적 해석부터 수시 6장 설계와 상담까지 함께해요.'],
  ['labstock', 'Lab_Stock', '초·중·고 과학실 시약 관리예요.\n재고, 사용 기록, 재주문 알림을 한 화면에서 봐요.'],
];

export function openContact({ app, workHeader }) {
  app.innerHTML = `<section class="gyo-full">${workHeader('문의')}
    <div class="min-h-0 flex-1 overflow-auto"><article id="contact" class="max-w-[680px] px-10 py-8">
      <h2 class="text-[18px]!">교점에 문의하기</h2>
      <p class="mt-2 text-[14px] text-[#444]">기능 요청이나 쓰다가 막힌 점을 남겨 주세요. 구글 설문이 브라우저에서 열려요.</p>
      <dl class="mt-4 flex flex-col gap-2 text-[13px]">${ASK.map(([k, v]) => `<div class="flex gap-3 rounded-lg bg-[#f5f5f5] px-4 py-[11px]"><dt class="font-semibold">${k}</dt><dd class="text-[#444]">${v}</dd></div>`).join('')}</dl>
      <p class="mt-4 flex items-center gap-3"><button type="button" id="contact-form" data-link="form" class="h-9 rounded-lg bg-[#4c6ef5] px-4 text-[13px] font-semibold text-white">문의 남기기 ↗</button><span class="text-[12px] text-[#707070]">학생 이름·학번·성적은 적지 말아 주세요.</span></p>
      <hr class="my-7 border-[#e0e0e0]">
      <h2 class="text-[18px]!">만든이</h2>
      <p class="mt-2 flex items-baseline gap-2"><b class="text-[15px]">김하연</b><span class="text-[13px] text-[#707070]">속초고등학교 교육과정부장</span></p>
      <h3 class="mt-5 text-[13px] font-semibold text-[#707070]">다른 웹앱</h3>
      <ul class="mt-3 flex flex-col gap-3">${APPS.map(([k, n, d]) => `<li class="flex items-center gap-4 rounded-xl border border-[#e0e0e0] p-3">
        <img src="brand/apps/${k}.png" alt="${n} 첫 화면" width="160" height="84" class="h-[84px] w-[160px] flex-none rounded-md object-cover">
        <div><b class="text-[14px]">${n}</b><p class="mt-1 whitespace-pre-line text-[12px] leading-[1.5] text-[#444]">${d}</p>
        <button type="button" data-link="${k}" class="mt-1 text-[13px] font-semibold text-[#4c6ef5]">열기 ↗</button></div></li>`).join('')}</ul>
    </article></div></section>`;
  for (const b of app.querySelectorAll('[data-link]')) b.onclick = () => window.gyojeom.openLink(b.dataset.link);
}
