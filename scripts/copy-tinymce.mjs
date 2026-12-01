import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('public/tinymce', { recursive: true });
cpSync('node_modules/tinymce','public/tinymce', { recursive: true });
