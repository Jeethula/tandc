// Dependency-free static site build. Only this output is served by Vercel.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=path.join(root,'landing-page'),out=path.join(source,'dist');
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(path.join(out,'assets'),{recursive:true});
for(const file of ['index.html','privacy.html','styles.css','site.js'])await fs.copyFile(path.join(source,file),path.join(out,file));
for(const file of ['01-understand-before-you-agree.jpg','02-find-the-agreement.jpg','03-follow-the-evidence.jpg','04-choose-your-ai.jpg'])await fs.copyFile(path.join(root,'store-assets/chrome-store-v1.3.3',file),path.join(out,'assets',file));
for(const size of [16,32,48,128])await fs.copyFile(path.join(root,`icons/icon-${size}.png`),path.join(out,`assets/icon-${size}.png`));
console.log('Static website built: landing-page/dist (home + /privacy + current product assets).');
