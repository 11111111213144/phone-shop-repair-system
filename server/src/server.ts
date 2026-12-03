import app from './app';
import { config } from './lib/config';

app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port} (${config.nodeEnv})`);
});
