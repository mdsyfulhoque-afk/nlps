/*
 * Bikri Bondhu chat widget (test mode).
 * Put this one line on any website, before </body>:
 *   <script src="https://YOUR-APP.vercel.app/widget.js" data-shop="YOUR-SHOP-ID" async></script>
 */
(function () {
  var script = document.currentScript;
  if (!script) {
    var all = document.querySelectorAll('script[data-shop]');
    script = all[all.length - 1];
  }
  if (!script) return;
  var shop = script.getAttribute("data-shop");
  if (!shop) return;
  var base = new URL(script.src, location.href).origin;
  var color = script.getAttribute("data-color") || "#b4235a";
  var label = script.getAttribute("data-label") || "চ্যাট করুন";

  var btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", "Open chat");
  btn.innerHTML = '<span style="font-size:20px;line-height:1">💬</span><span>' + label + "</span>";
  btn.style.cssText =
    "position:fixed;right:18px;bottom:18px;z-index:2147483000;display:flex;align-items:center;gap:8px;" +
    "padding:12px 16px;border:0;border-radius:999px;background:" + color + ";color:#fff;font:600 15px system-ui,sans-serif;" +
    "box-shadow:0 6px 20px rgba(0,0,0,.18);cursor:pointer";

  var frame = null;
  function open() {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.src = base + "/chat/" + encodeURIComponent(shop) + "?embed=1";
      frame.title = "Shop chat";
      frame.style.cssText =
        "position:fixed;right:18px;bottom:84px;z-index:2147483001;width:380px;max-width:calc(100vw - 24px);" +
        "height:600px;max-height:calc(100vh - 110px);border:1px solid #eee;border-radius:16px;background:#fff;" +
        "box-shadow:0 12px 40px rgba(0,0,0,.22)";
      document.body.appendChild(frame);
    } else {
      frame.style.display = "block";
    }
    btn.style.display = "none";
    if (window.innerWidth < 500) {
      frame.style.right = "0";
      frame.style.bottom = "0";
      frame.style.width = "100vw";
      frame.style.maxWidth = "100vw";
      frame.style.height = "100vh";
      frame.style.maxHeight = "100vh";
      frame.style.borderRadius = "0";
    }
  }
  function close() {
    if (frame) frame.style.display = "none";
    btn.style.display = "flex";
  }
  btn.addEventListener("click", open);
  window.addEventListener("message", function (e) {
    if (e.origin === base && e.data && e.data.type === "bb-close") close();
  });
  document.body.appendChild(btn);
})();
