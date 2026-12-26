import {createApp} from './app.js';
const port=process.env.PORT||3000;
createApp().listen(port,()=>console.log(`LINGUORA: http://localhost:${port}${process.env.OPENAI_API_KEY?'':' (DEMO MODE)'}`));
