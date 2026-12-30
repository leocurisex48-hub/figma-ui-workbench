;(() => {
  const canvas = document.querySelector('main > section')
  if (!canvas || document.getElementById('sourceStart')) return
  canvas.insertAdjacentHTML('beforeend', `
    <div id="sourceStart" role="group" aria-labelledby="startTitle">
      <div class="startHeading">
        <h2 id="startTitle">导入设计稿</h2>
        <p>检查图层与布局，生成 Creator 预制体</p>
      </div>
      <button type="button" data-source-action="figma">
        <svg class="board" viewBox="0 0 340 170" aria-hidden="true">
          <rect x="61" y="32" width="190" height="115" rx="9" fill="#d9d7f5"/>
          <rect x="70" y="24" width="190" height="115" rx="9" fill="white" stroke="#bcb9e4"/>
          <path d="M70 44h190" stroke="#e0dff2"/>
          <circle cx="81" cy="34" r="2" fill="#fa786f"/><circle cx="88" cy="34" r="2" fill="#eeb54c"/><circle cx="95" cy="34" r="2" fill="#26b992"/>
          <rect x="80" y="55" width="71" height="73" rx="5" fill="#dfdcff"/>
          <path d="M80 109 96 86l14 12 17-23 24 30v18q0 5-5 5H85q-5 0-5-5Z" fill="#9891e9"/>
          <circle cx="97" cy="70" r="8" fill="#fff"/>
          <path d="M166 63h55" stroke="#514699" stroke-width="7" stroke-linecap="round"/>
          <path d="M165 78h73m-73 8h55" stroke="#d2d2e6" stroke-width="4" stroke-linecap="round"/>
          <rect x="165" y="103" width="64" height="18" rx="5" fill="#7361d9"/>
          <path d="M184 112h26" stroke="white" stroke-width="3" stroke-linecap="round"/>
          <g fill="white" stroke="#1886ee" stroke-width="1.4">
            <path fill="none" d="M159 98h76v28h-76z"/>
            <path d="M156 95h6v6h-6zm76 0h6v6h-6zm0 28h6v6h-6zm-76 0h6v6h-6z"/>
          </g>
          <path d="m224 117 28 11-12 4-5 12Z" fill="#34296e" stroke="white" stroke-width="2"/>
          <g transform="translate(44 48)">
            <rect width="48" height="54" rx="12" fill="#202232"/>
            <path d="M24 9h-6a6 6 0 0 0 0 12h6" fill="#ff5737"/>
            <path d="M24 9h6a6 6 0 0 1 0 12h-6" fill="#ff8e83"/>
            <path d="M24 21h-6a6 6 0 0 0 0 12h6" fill="#a572ff"/>
            <circle cx="30" cy="27" r="6" fill="#2ec5ff"/>
            <path d="M24 33h-6a6 6 0 1 0 6 6Z" fill="#18ce97"/>
          </g>
        </svg>
        <span class="actionText"><b>接收 Figma 选区</b><span>通过本地桥接连接 Figma 插件</span></span>
      </button>
      <button type="button" data-source-action="psd">
        <svg class="board" viewBox="0 0 340 170" aria-hidden="true">
          <defs>
            <pattern id="psdGrid" width="12" height="12" patternUnits="userSpaceOnUse">
              <rect width="12" height="12" fill="white"/><path d="M0 0h6v6H0zm6 6h6v6H6z" fill="#d3e5f7"/>
            </pattern>
            <clipPath id="psdClip"><rect x="62" y="53" width="158" height="96" rx="7"/></clipPath>
          </defs>
          <rect x="98" y="22" width="158" height="96" rx="7" fill="#90c5ec" stroke="#67a6db"/>
          <rect x="80" y="37" width="158" height="96" rx="7" fill="url(#psdGrid)" stroke="#91b8de"/>
          <g clip-path="url(#psdClip)">
            <rect x="62" y="53" width="158" height="96" fill="#a7def6"/>
            <circle cx="166" cy="87" r="19" fill="#fff2c6"/>
            <path d="M62 105 97 76l55 51 38-29 30 18v33H62Z" fill="#529aca"/>
            <path d="m81 90 16-14 17 16-17-6-7 7Z" fill="white"/>
            <path d="M62 108q46 26 92 2t66-15v54H62Z" fill="#276aa8"/>
            <path d="M62 128q54-20 93 0t65-6v27H62Z" fill="#173f77"/>
          </g>
          <rect x="62" y="53" width="158" height="96" rx="7" fill="none" stroke="#fff" stroke-width="3"/>
          <rect x="208" y="64" width="68" height="52" rx="11" fill="#08294e"/>
          <text x="242" y="97" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" font-size="23" fill="#69d7ff">PSD</text>
        </svg>
        <span class="actionText"><b>选择 PSD 文件</b><span>从本机导入分层的 .psd 设计稿</span></span>
      </button>
      <button type="button" data-source-action="lanhu">
        <svg class="board" viewBox="0 0 340 170" aria-hidden="true">
          <rect x="76" y="24" width="184" height="118" rx="12" fill="#fff" stroke="#59b5b3" stroke-width="2"/>
          <rect x="92" y="42" width="58" height="58" rx="8" fill="#99e1db"/>
          <path d="M166 52h70m-70 18h50m-50 18h60" stroke="#208381" stroke-width="7" stroke-linecap="round"/>
          <rect x="92" y="114" width="148" height="12" rx="6" fill="#20b6a2"/>
        </svg>
        <span class="actionText"><b>导入蓝湖布局</b><span>选择布局 JSON 与 PNG 切图</span></span>
      </button>
    </div>`)
})()
