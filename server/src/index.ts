import { createApp } from './app';
import { openDatabase } from './db';

const port = Number(process.env.PORT ?? 4000);
const file = process.env.DATABASE_FILE ?? 'data/physiolab.db';

const db = openDatabase(file);
const app = createApp(db);

app.listen(port, () => {
  console.log(`PhysioLab API listening on http://localhost:${port}`);
  console.log(`Database: ${file}`);
  if (!process.env.JWT_SECRET) {
    console.warn('JWT_SECRET is not set, so a random one is in use. Sign-ins will not survive a restart.');
  }
});
