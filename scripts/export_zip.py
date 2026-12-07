import zipfile
import os

FILES_TO_PACK = [
    'manifest.json',
    'README.md',
    'LICENSE',
    'data/pl_en.json',
    'icons/icon-16.png',
    'icons/icon-32.png',
    'icons/icon-48.png',
    'icons/icon-128.png',
    'src/background.js',
    'src/config.js',
    'src/content.js',
    'src/db.js',
    'src/popup.html',
    'src/popup.js',
    'src/translator.js',
    'src/typer.js',
]

def main():
    zip_path = 'AutoLing.zip'
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel_path in FILES_TO_PACK:
            if os.path.exists(rel_path):
                zf.write(rel_path, rel_path)
            else:
                print(f'Warning: {rel_path} not found!')
    print(f'Exported {zip_path} ({os.path.getsize(zip_path):,} bytes)')

if __name__ == '__main__':
    main()
