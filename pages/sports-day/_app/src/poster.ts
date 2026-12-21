import QRCode from 'qrcode';

async function load(path: string) {
  const image = new Image();
  image.src = path;
  await image.decode();
  return image;
}

// 全程本地绘制，班级链接不会提交给第三方二维码服务。
export async function poster(url: string, backup: boolean) {
  const [banner, sun] = await Promise.all([
    load('./media/sunny.webp'), load('./media/icon-192.png'),
    document.fonts.load('80px KuaiLe', '阳光田园亲子运动会'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1560;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const text = (value: string, y: number, size: number, color: string, weight = 600) => {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = weight + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(value, 540, y);
  };
  ctx.fillStyle = '#fff9eb';
  ctx.fillRect(0, 0, 1080, 1560);
  const sky = ctx.createLinearGradient(0, 0, 0, 370);
  sky.addColorStop(0, '#f4fcfd');
  sky.addColorStop(1, '#cdf1fa');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 390);
  ctx.drawImage(banner, 0, 194, 1080, 603);
  const seam = ctx.createLinearGradient(0, 194, 0, 318);
  seam.addColorStop(0, '#dff6fc');
  seam.addColorStop(1, '#dff6fc00');
  ctx.fillStyle = seam;
  ctx.fillRect(0, 194, 1080, 124);
  text(backup ? '亲子活动  ·  备用报名入口' : '亲子活动  ·  班级报名接龙', 82, 34, '#306349');
  ctx.font = '94px KuaiLe, sans-serif';
  ctx.save();
  ctx.translate(540, 214);
  ctx.rotate(-0.024);
  const total = ctx.measureText('阳光田园亲子运动会').width;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#215e39';
  ctx.fillText('阳光田园', -total / 2, 0);
  ctx.fillStyle = '#d9531d';
  ctx.fillText('亲子运动会', -total / 2 + ctx.measureText('阳光田园').width, 0);
  ctx.restore();
  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.arc(540, 797, 59, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(540, 797, 48, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(sun, 493, 750, 94, 94);
  ctx.restore();
  text(backup ? '长按识别备用二维码' : '长按识别二维码报名', 914, 49, '#214b35', 700);
  text('选好项目，填上孩子全名，看到“报名成功”就报好啦', 974, 32, '#4a5d4a', 500);

  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const unit = Math.floor(405 / (count + 8));
  const origin = Math.floor(540 - count * unit / 2);
  const top = Math.floor(1210 - count * unit / 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(330, 1000, 420, 420);
  ctx.fillStyle = '#102f22';
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.modules.get(y, x)) ctx.fillRect(origin + x * unit, top + y * unit, unit, unit);
    }
  }
  text('如无法打开，请将孩子全名和项目私发老师确认', 1475, 31, '#435746', 500);
  text('本班专用，请勿外传', 1524, 26, '#70684d', 500);
  return canvas.toDataURL('image/png');
}
