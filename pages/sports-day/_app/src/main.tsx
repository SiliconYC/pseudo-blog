import { createRoot } from 'react-dom/client';
import { Component, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import App from './App';
import { route } from './board';
import './styles.css';
import './catalog.css';
import './sheet.css';

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="startup">
      <img src="./icon.svg" alt="" width="64" />
      <h1>页面暂时出了点问题</h1>
      <p>请刷新并核对接龙名单，避免重复报名。</p>
      <button className="primary" onClick={() => location.reload()}>刷新页面</button>
    </div>;
  }
}

const root = createRoot(document.getElementById('root')!);
function showPage() {
  root.render(<Boundary key={location.hash}>
    <MotionConfig reducedMotion="user" transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
      <App route={route(location.hash)} />
    </MotionConfig>
  </Boundary>);
}

window.addEventListener('hashchange', showPage);
showPage();
