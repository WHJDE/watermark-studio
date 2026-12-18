/* Watermark Studio — client-side batch watermarking. No uploads, no dependencies. */
(function () {
  "use strict";

  var state = { items: [], seq: 1, renderTimer: null, renderToken: 0 };
  var $ = function (sel) { return document.querySelector(sel); };

  // --------------------------------------------------------------- settings

  function readSettings() {
    return {
      text: $("#wm-text").value.trim() || "© Watermark",
      size: +$("#wm-size").value,
      opacity: +$("#wm-opacity").value / 100,
      rotate: +$("#wm-rotate").value * Math.PI / 180,
      color: $("#wm-color").value,
      stroke: $("#wm-stroke").checked,
      tile: $("#wm-tile").checked,
      gap: +$("#wm-gap").value,
      pos: $("#wm-pos").value,
      format: $("#out-format").value,
      maxEdge: +$("#out-max").value,
      quality: +$("#out-quality").value / 100
    };
  }

  function hexToRgba(hex, alpha) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }

  // --------------------------------------------------------------- drawing

  function drawWatermark(ctx, w, h, s) {
    ctx.save();
    ctx.font = "600 " + s.size + "px -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = hexToRgba(s.color, s.opacity);
    ctx.strokeStyle = "rgba(0,0,0," + Math.min(0.75, 0.35 * s.opacity + 0.12) + ")";
    ctx.lineWidth = Math.max(1, s.size / 14);
    ctx.lineJoin = "round";

    function stamp(x, y, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (s.stroke) ctx.strokeText(s.text, 0, 0);
      ctx.fillText(s.text, 0, 0);
      ctx.restore();
    }

    if (s.tile) {
      ctx.textAlign = "center";
      var textWidth = ctx.measureText(s.text).width;
      var stepX = Math.max(textWidth + s.gap, s.gap * 1.4);
      var stepY = Math.max(s.size * 2.2 + s.gap * 0.5, 56);
      var reach = Math.sqrt(w * w + h * h) / 2 + stepX;
      for (var y = -reach; y <= reach; y += stepY) {
        for (var x = -reach; x <= reach; x += stepX) {
          stamp(w / 2 + x, h / 2 + y, s.rotate);
        }
      }
    } else {
      var pad = Math.round(Math.min(w, h) * 0.05) + s.size * 0.6;
      var anchors = {
        tl: [pad, pad], tr: [w - pad, pad],
        bl: [pad, h - pad], br: [w - pad, h - pad],
        center: [w / 2, h / 2]
      };
      var pos = anchors[s.pos] || anchors.br;
      ctx.textAlign = s.pos === "center" ? "center" : (s.pos === "tr" || s.pos === "br" ? "right" : "left");
      stamp(pos[0], pos[1], s.rotate);
    }
    ctx.restore();
  }

  function renderItem(item, s) {
    return new Promise(function (resolve, reject) {
      var scale = s.maxEdge > 0 ? Math.min(1, s.maxEdge / Math.max(item.width, item.height)) : 1;
      var w = Math.max(1, Math.round(item.width * scale));
      var h = Math.max(1, Math.round(item.height * scale));

      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      if (s.format === "jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(item.img, 0, 0, w, h);
      drawWatermark(ctx, w, h, s);

      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error("导出失败")); return; }
        resolve({ blob: blob, width: w, height: h });
      }, "image/" + s.format, s.quality);
    });
  }

  // --------------------------------------------------------------- files & cards

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, width: img.naturalWidth, height: img.naturalHeight, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("无法读取图片"));
      };
      img.src = url;
    });
  }

  function outName(item, format) {
    var base = item.name.replace(/\.[^.]+$/, "");
    return base + "-watermarked." + (format === "jpeg" ? "jpg" : format);
  }

  function buildCard(item) {
    var card = document.createElement("article");
    card.className = "card";
    card.innerHTML =
      '<div class="thumb"><img alt="预览"><div class="spinner">渲染中…</div></div>' +
      '<div class="card-meta"><span class="card-name"></span><span class="card-dims"></span></div>' +
      '<div class="card-actions">' +
      '<button type="button" class="dl" disabled>下载</button>' +
      '<button type="button" class="rm" title="移除这张">移除</button>' +
      "</div>";
    card.querySelector(".card-name").textContent = item.name;
    card.querySelector(".card-dims").textContent = item.width + "×" + item.height;
    card.querySelector(".rm").addEventListener("click", function () { removeItem(item); });
    card.querySelector(".dl").addEventListener("click", function () {
      if (item.blob) downloadBlob(item.blob, outName(item, readSettings().format));
    });
    return card;
  }

  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList).filter(function (f) {
      return f.type && f.type.indexOf("image/") === 0;
    });
    if (!files.length) {
      setStatus("没有可用的图片文件（只支持 JPG / PNG / WebP）。");
      return;
    }
    var jobs = files.map(function (file) {
      return loadImage(file).then(function (loaded) {
        var item = {
          id: state.seq++,
          file: file,
          name: file.name,
          img: loaded.img,
          srcUrl: loaded.url,
          width: loaded.width,
          height: loaded.height,
          blob: null,
          outUrl: null,
          card: null
        };
        item.card = buildCard(item);
        state.items.push(item);
        $("#gallery").appendChild(item.card);
      }).catch(function () {
        setStatus("有 1 张图片读取失败，已跳过。");
      });
    });
    Promise.all(jobs).then(function () {
      updateCount();
      scheduleRender(0);
    });
  }

  function removeItem(item) {
    var idx = state.items.indexOf(item);
    if (idx === -1) return;
    state.items.splice(idx, 1);
    if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    if (item.srcUrl) URL.revokeObjectURL(item.srcUrl);
    item.card.remove();
    updateCount();
    if (!state.items.length) setStatus("添加图片后自动生成带水印的预览。");
  }

  function clearAll() {
    state.items.slice().forEach(removeItem);
    state.renderToken++;
  }

  function updateCount() {
    var n = state.items.length;
    $("#count").textContent = n + " 张";
    $("#btn-zip").disabled = n === 0;
    $("#btn-clear").disabled = n === 0;
  }

  function setStatus(text) {
    $("#status").textContent = text;
  }

  // --------------------------------------------------------------- rendering

  function scheduleRender(delay) {
    clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(renderAll, delay == null ? 140 : delay);
  }

  function renderAll() {
    var token = ++state.renderToken;
    var s = readSettings();
    var total = state.items.length;
    if (!total) {
      setStatus("添加图片后自动生成带水印的预览。");
      return;
    }
    var done = 0;
    setStatus("渲染中 0/" + total);
    var chain = Promise.resolve();

    state.items.forEach(function (item) {
      chain = chain.then(function () {
        if (token !== state.renderToken) return null;
        return renderItem(item, s).then(function (res) {
          if (token !== state.renderToken) return null;
          if (item.outUrl) URL.revokeObjectURL(item.outUrl);
          item.blob = res.blob;
          item.outUrl = URL.createObjectURL(res.blob);
          var thumb = item.card.querySelector(".thumb");
          thumb.querySelector("img").src = item.outUrl;
          thumb.classList.add("ready");
          item.card.querySelector(".dl").disabled = false;
          item.card.querySelector(".card-dims").textContent = res.width + "×" + res.height;
          done++;
          if (token === state.renderToken) setStatus("已渲染 " + done + "/" + total + "，改参数会实时更新");
        }).catch(function () {
          done++;
        });
      });
    });
  }

  // --------------------------------------------------------------- download

  function downloadBlob(blob, name) {
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function timestamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }

  function uniqueName(name, used) {
    if (!used[name]) { used[name] = 1; return name; }
    var dot = name.lastIndexOf(".");
    var base = dot === -1 ? name : name.slice(0, dot);
    var ext = dot === -1 ? "" : name.slice(dot);
    var n = ++used[name];
    var candidate = base + "-" + n + ext;
    while (used[candidate]) { n++; candidate = base + "-" + n + ext; }
    used[candidate] = 1;
    return candidate;
  }

  function downloadZip() {
    if (!state.items.length) return;
    var btn = $("#btn-zip");
    var s = readSettings();
    var total = state.items.length;
    var files = [];
    var used = {};
    var done = 0;
    btn.disabled = true;
    setStatus("打包中 0/" + total);

    var chain = Promise.resolve();
    state.items.forEach(function (item) {
      chain = chain.then(function () {
        return renderItem(item, s).then(function (res) {
          return res.blob.arrayBuffer().then(function (buf) {
            files.push({ name: uniqueName(outName(item, s.format), used), data: new Uint8Array(buf) });
            done++;
            setStatus("打包中 " + done + "/" + total);
          });
        });
      });
    });

    chain.then(function () {
      var zip = createZip(files);
      downloadBlob(zip, "watermarked-" + timestamp() + ".zip");
      setStatus("已打包 " + files.length + " 张图片并开始下载");
    }).catch(function (err) {
      setStatus("打包失败：" + err.message);
    }).then(function () {
      btn.disabled = state.items.length === 0;
    });
  }

  // --------------------------------------------------------------- demo

  function loadDemo() {
    var names = ["jiangnan.jpg", "sunset.jpg"];
    setStatus("正在加载示例图片…");
    Promise.all(names.map(function (name) {
      return fetch("demo/" + name).then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.blob();
      }).then(function (blob) {
        return new File([blob], name, { type: blob.type || "image/jpeg" });
      });
    })).then(function (files) {
      addFiles(files);
    }).catch(function () {
      setStatus("示例图片加载失败：请通过本地服务器或 GitHub Pages 打开本页。");
    });
  }

  // --------------------------------------------------------------- wiring

  function syncLabels() {
    $("#size-val").textContent = $("#wm-size").value;
    $("#opacity-val").textContent = $("#wm-opacity").value + "%";
    $("#rotate-val").textContent = $("#wm-rotate").value + "°";
    $("#gap-val").textContent = $("#wm-gap").value;
    $("#quality-val").textContent = $("#out-quality").value + "%";
    var tile = $("#wm-tile").checked;
    $("#gap-field").hidden = !tile;
    $("#pos-field").hidden = tile;
    $("#quality-field").style.display = $("#out-format").value === "png" ? "none" : "";
  }

  function bindUi() {
    var panel = document.querySelector(".panel");
    panel.addEventListener("input", function (ev) {
      if (ev.target.type === "file") return;
      syncLabels();
      scheduleRender();
    });
    panel.addEventListener("change", function () {
      syncLabels();
      scheduleRender(0);
    });

    var dropzone = $("#dropzone");
    var fileInput = $("#file-input");
    dropzone.addEventListener("click", function () { fileInput.click(); });
    dropzone.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener("change", function () {
      addFiles(fileInput.files);
      fileInput.value = "";
    });

    ["dragenter", "dragover"].forEach(function (type) {
      dropzone.addEventListener(type, function (ev) {
        ev.preventDefault();
        dropzone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (type) {
      dropzone.addEventListener(type, function (ev) {
        ev.preventDefault();
        dropzone.classList.remove("dragover");
      });
    });
    dropzone.addEventListener("drop", function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files) addFiles(ev.dataTransfer.files);
    });
    window.addEventListener("dragover", function (ev) { ev.preventDefault(); });
    window.addEventListener("drop", function (ev) { ev.preventDefault(); });

    $("#btn-zip").addEventListener("click", downloadZip);
    $("#btn-clear").addEventListener("click", function () {
      clearAll();
      updateCount();
    });
    $("#demo-btn").addEventListener("click", function (ev) {
      ev.stopPropagation();
      loadDemo();
    });
  }

  syncLabels();
  bindUi();
  updateCount();

  // Exposed for automated previews / tests; the UI never depends on it.
  window.WatermarkStudio = { addFiles: addFiles, loadDemo: loadDemo, readSettings: readSettings };
})();
