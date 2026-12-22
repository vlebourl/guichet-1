import '@fontsource/archivo-narrow/latin-400.css';
import '@fontsource/archivo-narrow/latin-700.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './ui/styles.css';
import { render } from 'preact';
import { start } from './app';
import { registerPwa } from './pwa';
import { App } from './ui/App';

void start().finally(() => render(<App />, document.getElementById('app')!));
registerPwa();
