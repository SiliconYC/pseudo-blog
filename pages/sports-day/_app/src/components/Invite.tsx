import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Download, QrCode } from 'lucide-react';
import { Choice, ErrorMessage, Sheet, SheetButton, Spinner } from './Shared';

export function Invite({ primary, alternate }: { primary: string; alternate: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'main' | 'backup'>('main');
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const backup = kind === 'backup';
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    setImage('');
    setError('');
    import('../poster').then(({ poster }) => poster(backup ? alternate : primary, backup))
      .then((data) => { if (!stopped) setImage(data); })
      .catch(() => { if (!stopped) setError('无法生成二维码，请使用复制链接。'); });
    return () => { stopped = true; };
  }, [alternate, backup, open, primary]);
  return <>
    <SheetButton className="soft" onClick={() => setOpen(true)}><QrCode />报名海报</SheetButton>
    <AnimatePresence>{open && <Sheet title="班级报名海报" close={() => setOpen(false)} locked={false}>
      <Choice label="选择海报入口" options={[['main', '班级链接'], ['backup', '备用链接']]} value={kind} onChange={setKind} />
      <div className="poster">
        {image ? <>
          <img src={image} alt="长按保存班级报名二维码海报" />
          <a className="primary wide" download={'阳光田园亲子运动会-' + (backup ? '备用' : '班级') + '报名.png'} href={image}>
            <Download />保存海报
          </a>
        </> : !error && <Spinner />}
        <ErrorMessage message={error} />
      </div>
    </Sheet>}</AnimatePresence>
  </>;
}
