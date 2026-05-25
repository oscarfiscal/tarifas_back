import { app } from './app.js';
import { config } from './config.js';

app.listen(config.port, '0.0.0.0', () => {
  console.log(`API escuchando en http://0.0.0.0:${config.port}`);
});
