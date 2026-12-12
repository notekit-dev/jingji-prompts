import net from "node:net";
import tls from "node:tls";

function encodeMimeHeader(text) {
  const s = String(text || "");
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  return `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;
}

function extractAddress(raw) {
  const m = String(raw || "").match(/<([^>]+)>/);
  return (m ? m[1] : String(raw || "")).trim();
}

function formatFromHeader(fromRaw) {
  const raw = String(fromRaw || "").trim();
  const m = raw.match(/^(.*)<([^>]+)>$/);
  if (!m) return raw;
  const name = m[1].trim().replace(/^["']|["']$/g, "");
  const addr = m[2].trim();
  if (!name) return `<${addr}>`;
  return `${encodeMimeHeader(name)} <${addr}>`;
}

function createLineReader(socket) {
  let buffer = "";
  const waiters = [];
  let closedErr = null;

  const onData = (chunk) => {
    buffer += chunk.toString("utf8");
    while (waiters.length) {
      const idx = buffer.indexOf("\r\n");
      if (idx < 0) break;
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      waiters.shift().resolve(line);
    }
  };
  const onError = (err) => {
    closedErr = err || new Error("SMTP 连接中断");
    while (waiters.length) waiters.shift().reject(closedErr);
  };
  const onClose = () => {
    closedErr = closedErr || new Error("SMTP 连接已关闭");
    while (waiters.length) waiters.shift().reject(closedErr);
  };

  socket.on("data", onData);
  socket.on("error", onError);
  socket.on("close", onClose);

  return {
    detach() {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    },
    readLine(timeoutMs = 15000) {
      const idx = buffer.indexOf("\r\n");
      if (idx >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        return Promise.resolve(line);
      }
      if (closedErr) return Promise.reject(closedErr);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const i = waiters.findIndex((w) => w.resolve === wrappedResolve);
          if (i >= 0) waiters.splice(i, 1);
          reject(new Error("SMTP 响应超时"));
        }, timeoutMs);
        const wrappedResolve = (line) => {
          clearTimeout(timer);
          resolve(line);
        };
        const wrappedReject = (err) => {
          clearTimeout(timer);
          reject(err);
        };
        waiters.push({ resolve: wrappedResolve, reject: wrappedReject });
      });
    },
    async readResponse() {
      const lines = [];
      let code = 0;
      while (true) {
        const line = await this.readLine();
        lines.push(line);
        const m = line.match(/^(\d{3})([ -])(.*)$/);
        if (m) {
          code = Number(m[1]);
          if (m[2] === " ") break;
        } else {
          break;
        }
      }
      return { code, text: lines.join("\n") };
    },
  };
}

export async function sendSmtpMail(smtpConfig, { to, subject, text }) {
  const { host, port, secure, user, pass, from } = smtpConfig || {};
  if (!host) {
    throw new Error("未配置 SMTP_HOST 发信服务器");
  }
  const fromHeader = formatFromHeader(from || user);
  const fromAddr = extractAddress(from || user);
  const toAddr = extractAddress(to);
  if (!fromAddr || !toAddr) {
    throw new Error("发件人或收件人邮箱无效");
  }

  let socket = await new Promise((resolve, reject) => {
    const s = secure
      ? tls.connect({ host, port, servername: host, timeout: 15000 }, () => resolve(s))
      : net.connect({ host, port, timeout: 15000 }, () => resolve(s));
    s.once("error", reject);
  });

  let reader = createLineReader(socket);

  const sendCmd = async (cmd, expectCodes) => {
    socket.write(`${cmd}\r\n`);
    const res = await reader.readResponse();
    if (!expectCodes.includes(res.code)) {
      throw new Error(`SMTP 失败 (${res.code}): ${res.text}`);
    }
    return res;
  };

  try {
    const greeting = await reader.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP 欢迎响应异常 (${greeting.code}): ${greeting.text}`);
    }
    const ehloHost = "localhost";
    const ehlo = await sendCmd(`EHLO ${ehloHost}`, [250]);

    if (!secure && /STARTTLS/i.test(ehlo.text)) {
      await sendCmd("STARTTLS", [220]);
      reader.detach();
      socket = await new Promise((resolve, reject) => {
        const upgraded = tls.connect({ socket, servername: host }, () => resolve(upgraded));
        upgraded.once("error", reject);
      });
      reader = createLineReader(socket);
      await sendCmd(`EHLO ${ehloHost}`, [250]);
    }

    if (user && pass) {
      await sendCmd("AUTH LOGIN", [334]);
      await sendCmd(Buffer.from(user, "utf8").toString("base64"), [334]);
      await sendCmd(Buffer.from(pass, "utf8").toString("base64"), [235]);
    }

    await sendCmd(`MAIL FROM:<${fromAddr}>`, [250]);
    await sendCmd(`RCPT TO:<${toAddr}>`, [250, 251]);
    await sendCmd("DATA", [354]);

    const bodyBase64 = Buffer.from(String(text || ""), "utf8")
      .toString("base64")
      .replace(/.{1,76}/g, "$&\r\n");

    const message = [
      `From: ${fromHeader}`,
      `To: <${toAddr}>`,
      `Subject: ${encodeMimeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: base64",
      "",
      bodyBase64,
      ".",
      "",
    ].join("\r\n");

    socket.write(message);
    const dataRes = await reader.readResponse();
    if (dataRes.code !== 250) {
      throw new Error(`SMTP 投递失败 (${dataRes.code}): ${dataRes.text}`);
    }
    try {
      await sendCmd("QUIT", [221, 250]);
    } catch {
      // ignore close errors after delivery
    }
  } finally {
    try {
      socket.end();
      socket.destroy();
    } catch {
      // ignore
    }
  }
}

export async function sendResendMail(resendCfg, { to, subject, text, html, replyTo }, fetchImpl = fetch) {
  const apiKey = String(resendCfg?.apiKey || "").trim();
  const from = String(resendCfg?.from || "").trim();
  const toAddr = extractAddress(to);
  const replyAddr = extractAddress(replyTo || resendCfg?.replyTo || "");
  if (!apiKey || !from) {
    throw new Error("Resend 配置不完整（请填写 RESEND_API_KEY 与 RESEND_FROM）");
  }
  if (!toAddr) {
    throw new Error("无效的收件邮箱地址");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [toAddr],
        subject: String(subject || ""),
        text: String(text || ""),
        ...(html ? { html: String(html) } : {}),
        ...(replyAddr ? { reply_to: replyAddr } : {}),
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      throw new Error(`Resend 发信失败：${msg}`);
    }
    return { id: data?.id || "" };
  } finally {
    clearTimeout(timer);
  }
}
