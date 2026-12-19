/* ============ JSON 签名工具 · 业务逻辑 ============ */
(function () {
  'use strict';

  function $(id) {
    return document.getElementById(id);
  }

  var els = {
    json: $('jsonInput'),
    jsonStatus: $('jsonStatus'),
    jsonMeta: $('jsonMeta'),
    formatBtn: $('formatBtn'),
    segControl: $('segControl'),
    tabMd5: $('tabMd5'),
    tabRsa: $('tabRsa'),
    tabAes: $('tabAes'),
    algoDesc: $('algoDesc'),
    keyTitle: $('keyTitle'),
    paneMd5: $('paneMd5'),
    paneRsa: $('paneRsa'),
    paneAes: $('paneAes'),
    secret: $('secretInput'),
    genSecret: $('genSecretBtn'),
    pem: $('pemInput'),
    bitsControl: $('bitsControl'),
    genRsa: $('genRsaBtn'),
    genRsaLabel: $('genRsaLabel'),
    pubBox: $('pubBox'),
    pubText: $('pubText'),
    copyPub: $('copyPubBtn'),
    copyPubLabel: $('copyPubLabel'),
    aesKey: $('aesKeyInput'),
    genAes: $('genAesBtn'),
    aesBitsControl: $('aesBitsControl'),
    aesModeControl: $('aesModeControl'),
    alert: $('alertBox'),
    alertText: $('alertText'),
    signBtn: $('signBtn'),
    resultCard: $('resultCard'),
    resultTag: $('resultTag'),
    resultEmpty: $('resultEmpty'),
    resultText: $('resultText'),
    copyBtn: $('copyBtn'),
    copyLabel: $('copyLabel'),
    clearBtn: $('clearBtn')
  };

  var state = {
    algo: 'md5',
    signature: '',
    rsaBits: 2048,
    generating: false,
    aesBits: 256,
    aesMode: 'cbc'
  };

  var SAMPLE_JSON =
    '{\n' +
    '  "orderId": "A20241009-001",\n' +
    '  "amount": 1299.00,\n' +
    '  "currency": "CNY",\n' +
    '  "timestamp": 1728470400000\n' +
    '}';

  /* ---------- 错误提示条 ---------- */
  function showAlert(msg) {
    els.alertText.textContent = msg;
    els.alert.classList.add('is-show');
  }

  function hideAlert() {
    els.alert.classList.remove('is-show');
  }

  /* ---------- JSON 校验 ---------- */
  function setStatus(type, text) {
    var dotClass = 'dot dot-' + type;
    els.jsonStatus.innerHTML = '<i class="' + dotClass + '"></i>' + text;
  }

  function locatePosition(json, pos) {
    var before = json.slice(0, pos);
    var line = before.split('\n').length;
    var col = pos - before.lastIndexOf('\n');
    return { line: line, col: col };
  }

  function validateJson() {
    var text = els.json.value;
    els.jsonMeta.textContent = text ? text.length + ' 字符' : '';

    if (text.length === 0) {
      setStatus('idle', '等待输入');
      return null;
    }

    try {
      JSON.parse(text);
      setStatus('ok', 'JSON 格式有效');
      return null;
    } catch (e) {
      var match = /position\s+(\d+)/i.exec(e.message);
      if (match) {
        var loc = locatePosition(text, parseInt(match[1], 10));
        setStatus('err', '解析错误 · 第 ' + loc.line + ' 行第 ' + loc.col + ' 列');
      } else {
        setStatus('err', 'JSON 格式无效');
      }
      return e;
    }
  }

  var validateTimer = null;
  els.json.addEventListener('input', function () {
    clearTimeout(validateTimer);
    validateTimer = setTimeout(validateJson, 300);
  });

  /* ---------- 格式化 JSON ---------- */
  els.formatBtn.addEventListener('click', function () {
    var text = els.json.value;
    if (!text.trim()) {
      showAlert('JSON 内容为空，无法格式化');
      return;
    }
    try {
      var parsed = JSON.parse(text);
      els.json.value = JSON.stringify(parsed, null, 2);
      validateJson();
      hideAlert();
    } catch (e) {
      showAlert('格式化失败：JSON 语法有误，请先修正错误（签名时将按原文处理）');
    }
  });

  /* ---------- 签名方式切换 ---------- */
  var ALGO_META = {
    md5: {
      pos: 0,
      title: '密钥 <em>SECRET</em>',
      desc: 'md5(JSON 原文 + secret)，输出 32 位小写十六进制字符串'
    },
    rsa: {
      pos: 1,
      title: 'RSA 私钥 <em>PRIVATE KEY</em>',
      desc: 'SHA256withRSA（RSASSA-PKCS1-v1_5），使用 PKCS#1 / PKCS#8 PEM 私钥，输出 Base64'
    },
    aes: {
      pos: 2,
      title: 'AES 密钥 <em>SECRET KEY</em>',
      desc: 'AES 加密 JSON 原文（PKCS#7 填充），CBC 随机 IV 前置，输出 Base64'
    }
  };

  function switchAlgo(algo) {
    if (state.algo === algo) return;
    state.algo = algo;

    var meta = ALGO_META[algo];
    els.segControl.setAttribute('data-pos', String(meta.pos));

    els.tabMd5.classList.toggle('is-active', algo === 'md5');
    els.tabRsa.classList.toggle('is-active', algo === 'rsa');
    els.tabAes.classList.toggle('is-active', algo === 'aes');
    els.tabMd5.setAttribute('aria-selected', String(algo === 'md5'));
    els.tabRsa.setAttribute('aria-selected', String(algo === 'rsa'));
    els.tabAes.setAttribute('aria-selected', String(algo === 'aes'));

    els.paneMd5.classList.toggle('is-hidden', algo !== 'md5');
    els.paneRsa.classList.toggle('is-hidden', algo !== 'rsa');
    els.paneAes.classList.toggle('is-hidden', algo !== 'aes');

    els.keyTitle.innerHTML = meta.title;
    els.algoDesc.textContent = meta.desc;
    hideAlert();
  }

  els.tabMd5.addEventListener('click', function () {
    switchAlgo('md5');
  });
  els.tabRsa.addEventListener('click', function () {
    switchAlgo('rsa');
  });
  els.tabAes.addEventListener('click', function () {
    switchAlgo('aes');
  });

  /* ---------- 随机生成密钥 ---------- */
  function randomBytesHex(length) {
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint8Array(length);
      window.crypto.getRandomValues(arr);
      var out = '';
      for (var i = 0; i < arr.length; i++) {
        var b = arr[i].toString(16);
        out += b.length === 1 ? '0' + b : b;
      }
      return out;
    }
    return forge.util.bytesToHex(forge.random.getBytesSync(length));
  }

  els.genSecret.addEventListener('click', function () {
    els.secret.value = randomBytesHex(32);
    hideAlert();
  });

  /* ---------- MD5 签名 ---------- */
  function signMd5(json) {
    var secret = els.secret.value;
    if (secret.length === 0) {
      showAlert('请输入密钥（secret）');
      return null;
    }
    var md = forge.md.md5.create();
    md.update(json + secret, 'utf8');
    var hex = md.digest().toHex();
    return { value: hex, tag: 'MD5 · 32 字符' };
  }

  /* ---------- RSA 签名 ---------- */
  function signRsa(json) {
    var pem = els.pem.value.trim();
    if (!pem) {
      showAlert('请输入 RSA 私钥（PEM 格式）');
      return null;
    }

    var privateKey;
    try {
      privateKey = forge.pki.privateKeyFromPem(pem);
    } catch (e) {
      console.error('私钥解析失败:', e);
      showAlert(
        '无法解析 RSA 私钥：请确认是 PKCS#1（BEGIN RSA PRIVATE KEY）或 PKCS#8（BEGIN PRIVATE KEY）的 PEM 格式；带口令加密的私钥暂不支持'
      );
      return null;
    }

    try {
      var md = forge.md.sha256.create();
      md.update(json, 'utf8');
      var rawSig = privateKey.sign(md, 'RSASSA-PKCS1-v1_5');
      var base64 = forge.util.encode64(rawSig);
      var keyBits = privateKey.n.bitLength();
      return {
        value: base64,
        tag: 'RSA-SHA256 · 密钥 ' + keyBits + ' 位 · Base64'
      };
    } catch (e) {
      console.error('RSA 签名失败:', e);
      showAlert('RSA 签名计算失败：' + e.message);
      return null;
    }
  }

  /* ---------- RSA 密钥位数切换 ---------- */
  var bitBtns = els.bitsControl.querySelectorAll('.seg-bits-btn');
  for (var bi = 0; bi < bitBtns.length; bi++) {
    bitBtns[bi].addEventListener('click', function () {
      if (state.generating) return;
      var bits = parseInt(this.getAttribute('data-bits'), 10);
      state.rsaBits = bits;
      for (var j = 0; j < bitBtns.length; j++) {
        bitBtns[j].classList.remove('is-active');
      }
      this.classList.add('is-active');
      els.bitsControl.setAttribute('data-pos', bits === 2048 ? '0' : bits === 3072 ? '1' : '2');
    });
  }

  /* ---------- 生成 RSA 密钥对 ---------- */
  els.genRsa.addEventListener('click', function () {
    if (state.generating) return;

    state.generating = true;
    els.genRsa.disabled = true;
    els.genRsa.classList.add('is-loading');
    els.genRsaLabel.textContent = '生成中…（请稍候）';
    hideAlert();

    forge.pki.rsa.generateKeyPair({ bits: state.rsaBits, e: 0x10001 }, function (err, keypair) {
      state.generating = false;
      els.genRsa.disabled = false;
      els.genRsa.classList.remove('is-loading');
      els.genRsaLabel.textContent = '重新生成';

      if (err) {
        console.error('RSA 密钥生成失败:', err);
        showAlert('RSA 密钥对生成失败，请重试（位数越大耗时越长）');
        return;
      }

      var privPem = forge.pki.privateKeyInfoToPem(
        forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(keypair.privateKey))
      );
      var pubPem = forge.pki.publicKeyToPem(keypair.publicKey);

      els.pem.value = privPem.trim();
      els.pubText.textContent = pubPem.trim();
      els.pubBox.classList.remove('is-hidden');
    });
  });

  /* ---------- 复制公钥 ---------- */
  els.copyPub.addEventListener('click', function () {
    var pub = els.pubText.textContent;
    if (!pub) return;
    copyText(
      pub,
      function () {
        flashLabel(els.copyPubLabel, '已复制', '复制公钥');
      },
      function () {
        showAlert('复制失败，请手动选择公钥文本进行复制');
      }
    );
  });

  /* ---------- AES 位数切换 ---------- */
  var aesBitBtns = els.aesBitsControl.querySelectorAll('.seg-bits-btn');
  for (var ai = 0; ai < aesBitBtns.length; ai++) {
    aesBitBtns[ai].addEventListener('click', function () {
      var bits = parseInt(this.getAttribute('data-bits'), 10);
      state.aesBits = bits;
      for (var j = 0; j < aesBitBtns.length; j++) {
        aesBitBtns[j].classList.remove('is-active');
      }
      this.classList.add('is-active');
      els.aesBitsControl.setAttribute('data-pos', bits === 128 ? '0' : bits === 192 ? '1' : '2');
    });
  }

  /* ---------- AES 模式切换 ---------- */
  var aesModeBtns = els.aesModeControl.querySelectorAll('.seg-bits-btn');
  for (var am = 0; am < aesModeBtns.length; am++) {
    aesModeBtns[am].addEventListener('click', function () {
      var mode = this.getAttribute('data-mode');
      state.aesMode = mode;
      for (var j = 0; j < aesModeBtns.length; j++) {
        aesModeBtns[j].classList.remove('is-active');
      }
      this.classList.add('is-active');
      els.aesModeControl.setAttribute('data-pos', mode === 'cbc' ? '0' : '1');
    });
  }

  /* ---------- 生成 AES 密钥 ---------- */
  els.genAes.addEventListener('click', function () {
    var bytes = state.aesBits / 8;
    els.aesKey.value = randomBytesHex(bytes);
    hideAlert();
  });

  /* ---------- AES 加密签名 ---------- */
  function signAes(json) {
    var keyHex = els.aesKey.value.trim().toLowerCase();
    if (!keyHex) {
      showAlert('请输入 AES 密钥（Hex），或点击「生成密钥」');
      return null;
    }
    if (!/^[0-9a-f]+$/.test(keyHex)) {
      showAlert('AES 密钥需为十六进制字符串（0-9、a-f）');
      return null;
    }
    if (keyHex.length !== 32 && keyHex.length !== 48 && keyHex.length !== 64) {
      showAlert('AES 密钥长度需为 32 / 48 / 64 位十六进制字符（对应 128 / 192 / 256 位）');
      return null;
    }

    try {
      var keyBytes = forge.util.hexToBytes(keyHex);
      var mode = state.aesMode;
      var ivBytes = null;
      var cipher;
      if (mode === 'cbc') {
        ivBytes = forge.util.hexToBytes(randomBytesHex(16));
        cipher = forge.cipher.createCipher('AES-CBC', keyBytes);
        cipher.start({ iv: ivBytes });
      } else {
        cipher = forge.cipher.createCipher('AES-ECB', keyBytes);
        cipher.start();
      }
      cipher.update(forge.util.createBuffer(forge.util.encodeUtf8(json), 'raw'));
      var finished = cipher.finish();
      if (finished === false) {
        throw new Error('加密过程未正常结束');
      }
      var outBytes = cipher.output.getBytes();
      var payload = mode === 'cbc' ? ivBytes + outBytes : outBytes;
      var base64 = forge.util.encode64(payload);
      var bits = keyHex.length * 4;
      return {
        value: base64,
        tag:
          'AES-' + bits + '-' + mode.toUpperCase() + ' · Base64' + (mode === 'cbc' ? ' · IV 前置' : '')
      };
    } catch (e) {
      console.error('AES 加密失败:', e);
      showAlert('AES 加密失败：' + e.message);
      return null;
    }
  }

  /* ---------- 生成签名 ---------- */
  els.signBtn.addEventListener('click', function () {
    var json = els.json.value;
    if (json.length === 0) {
      showAlert('请输入待签 JSON 字符串');
      return;
    }

    var result;
    if (state.algo === 'md5') result = signMd5(json);
    else if (state.algo === 'rsa') result = signRsa(json);
    else result = signAes(json);
    if (!result) return;

    hideAlert();
    state.signature = result.value;
    els.resultTag.textContent = result.tag;
    els.resultTag.classList.remove('is-hidden');
    els.resultEmpty.classList.add('is-hidden');
    els.resultText.textContent = result.value;
    els.resultText.classList.remove('is-hidden');
    els.resultText.classList.remove('is-animated');
    // 强制重排以重启动画
    void els.resultText.offsetWidth;
    els.resultText.classList.add('is-animated');
    els.copyBtn.disabled = false;
    els.clearBtn.disabled = false;
  });

  /* ---------- 通用复制 ---------- */
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone, function () {
        if (legacyCopy(text)) onDone();
        else onFail();
      });
    } else if (legacyCopy(text)) {
      onDone();
    } else {
      onFail();
    }
  }

  function flashLabel(labelEl, doneText, normalText) {
    labelEl.textContent = doneText;
    setTimeout(function () {
      labelEl.textContent = normalText;
    }, 1600);
  }

  els.copyBtn.addEventListener('click', function () {
    if (!state.signature) return;
    copyText(
      state.signature,
      function () {
        flashLabel(els.copyLabel, '已复制', '复制结果');
      },
      function () {
        showAlert('复制失败，请手动选择结果文本进行复制');
      }
    );
  });

  /* ---------- 清空结果 ---------- */
  els.clearBtn.addEventListener('click', function () {
    state.signature = '';
    els.resultText.textContent = '';
    els.resultText.classList.add('is-hidden');
    els.resultEmpty.classList.remove('is-hidden');
    els.resultTag.textContent = '';
    els.resultTag.classList.add('is-hidden');
    els.copyBtn.disabled = true;
    els.clearBtn.disabled = true;
    els.copyLabel.textContent = '复制结果';
    hideAlert();
  });

  /* ---------- 初始化 ---------- */
  if (typeof forge === 'undefined') {
    els.signBtn.disabled = true;
    showAlert('加密库 forge 加载失败，请确认 vendor/forge.min.js 文件存在');
  }

  els.json.value = SAMPLE_JSON;
  validateJson();
})();
