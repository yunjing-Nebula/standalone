import './index.css';
import { createApp } from './app';

const mount = document.getElementById('app');
if (!mount) {
  throw new Error('挂载节点 #app 不存在');
}
mount.append(createApp());
