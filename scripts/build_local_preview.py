#!/usr/bin/env python3
"""Build a portable City X-Ray HTML file using Python's standard library."""

import argparse
import base64
import html
import json
import mimetypes
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
VIRTUAL_ROOT = 'https://city-xray.invalid/'
MIME_TYPES = {'.csv': 'text/csv', '.js': 'text/javascript', '.woff2': 'font/woff2',
              '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.md': 'text/markdown'}


def as_data(content, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(content).decode('ascii')


def safe_js(code):
    return re.sub(r'</script', lambda _: r'<\/script', code, flags=re.I)


def local_file(url, base):
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return None
    target = (base / unquote(parsed.path)).resolve()
    if ROOT not in target.parents or not target.is_file():
        raise ValueError('Missing project resource: ' + str(target))
    return target


def file_uri(path):
    mime = MIME_TYPES.get(path.suffix) or mimetypes.guess_type(path.name)[0]
    return as_data(path.read_bytes(), mime or 'application/octet-stream')


def embedded_css(code, base):
    def replace(match):
        url = match.group(2).strip()
        target = local_file(url, base)
        if target:
            return 'url("' + file_uri(target) + '")'
        return match.group()

    return re.sub(r"""url\(\s*(["']?)(.*?)\1\s*\)""", replace, code, flags=re.I)


def virtual_url(path):
    return VIRTUAL_ROOT + path.relative_to(ROOT).as_posix()


def offline_runtime(entrypoints):
    # ES modules keep their native scope and imports. Each import points to the
    # corresponding embedded data URL. Leave unrelated prototype modules out.
    imports = {}
    pending = list(reversed(entrypoints))
    while pending:
        module = pending.pop()
        name = virtual_url(module)
        if name in imports:
            continue
        code = module.read_text()

        def rewrite_import(match):
            dependency = local_file(match.group(2), module.parent)
            pending.append(dependency)
            return json.dumps(virtual_url(dependency))

        code = re.sub(r"""(["'])(\.{1,2}/[^"'\n]+?\.js)\1""", rewrite_import, code)
        code = code.replace('import.meta.url', json.dumps(virtual_url(module)))
        imports[name] = as_data(code.encode(), 'text/javascript')

    resources = set((ROOT / 'data').glob('*.csv'))
    resources.update((ROOT / 'data').glob('*.json'))
    resources.update((ROOT / 'assets').rglob('*.json'))
    resources.update((ROOT / 'assets/audio').glob('*.mp3'))
    payload = {p.relative_to(ROOT).as_posix(): file_uri(p) for p in sorted(resources)}
    resolver = """
    (() => {
      const files = FILE_DATA;
      const root = 'https://city-xray.invalid/';
      const directory = URL.canParse('.', location.href) ? new URL('.', location.href).href : null;
      const browserFetch = window.fetch.bind(window);
      window.fetch = (input, options) => {
        const raw = input instanceof Request ? input.url : String(input);
        const virtual = new URL(raw, root);
        let path;
        if (virtual.href.startsWith(root)) path = virtual.pathname.slice(1);
        else if (directory && virtual.href.startsWith(directory)) path = virtual.href.slice(directory.length).split(/[?#]/)[0];
        const embedded = path && files[decodeURIComponent(path)];
        return browserFetch(embedded || input, options);
      };
    })();
    """.replace('FILE_DATA', json.dumps(payload, separators=(',', ':')))
    license_files = [ROOT / 'LICENSE', *sorted((ROOT / 'assets/vendor').rglob('*LICENSE*'))]
    licenses = {p.relative_to(ROOT).as_posix(): p.read_text() for p in license_files}
    return ('<script>' + safe_js(resolver) + '</script>\n<script type="importmap">' +
            json.dumps({'imports': imports}, separators=(',', ':')) +
            '</script>\n<script type="application/json" id="software-licenses">' +
            safe_js(json.dumps(licenses)) + '</script>\n')


class ExportHTML(HTMLParser):
    """Inline requested resources while leaving semantic HTML and SVG intact."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.parts = []
        self.registry_index = None
        self.entrypoints = []
        self.deferred = []
        self.skip_script_end = False
        self.in_style = False

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        changed = False
        if attrs.get('style'):
            style = embedded_css(attrs['style'], ROOT)
            changed = style != attrs['style']
            attrs['style'] = style
        if tag == 'style':
            self.in_style = True
        if tag == 'link':
            rel = (attrs.get('rel') or '').lower().split()
            if any(kind in rel for kind in ['preconnect', 'dns-prefetch', 'modulepreload', 'preload']):
                return  # Embedded bytes are already part of this document.
            target = local_file(attrs.get('href', ''), ROOT)
            if 'stylesheet' in rel:
                if not target:
                    raise ValueError('Stylesheet must be local: ' + attrs['href'])
                self.parts.append('<style>' + embedded_css(target.read_text(), target.parent) + '</style>')
                return
        if tag == 'script' and 'src' in attrs:
            target = local_file(attrs['src'], ROOT)
            if not target:
                raise ValueError('Script must be local: ' + attrs['src'])
            if attrs.get('type') == 'module':
                if self.registry_index is None:
                    self.registry_index = len(self.parts)
                    self.parts.append('')
                self.entrypoints.append(target)
                self.parts.append('<script type="module">import ' + json.dumps(virtual_url(target)) + ';')
            elif 'defer' in attrs:
                # Inline classic scripts ignore defer. Run these at the end of
                # the body in source order, before deferred ES module evaluation.
                self.deferred.append('<script>' + safe_js(target.read_text()) + '</script>\n')
                self.skip_script_end = True
            else:
                self.parts.append('<script>' + safe_js(target.read_text()))
            return
        if tag in {'img', 'source', 'audio', 'video', 'link', 'a', 'image', 'track'}:
            for attribute in ('src', 'poster', 'href', 'xlink:href', 'srcset', 'imagesrcset'):
                raw = attrs.get(attribute)
                if not raw:
                    continue
                if attribute.endswith('srcset'):
                    if raw.startswith('data:'):
                        continue
                    candidates = []
                    for candidate in raw.split(','):
                        url, *descriptor = candidate.split()
                        target = local_file(url, ROOT)
                        if not target:
                            raise ValueError('Image source must be local: ' + url)
                        candidates.append(' '.join([file_uri(target)] + descriptor))
                    attrs[attribute] = ', '.join(candidates)
                    changed = True
                else:
                    target = local_file(raw, ROOT)
                    if target:
                        attrs[attribute] = file_uri(target)
                        if tag == 'a' and 'download' in attrs:
                            attrs['download'] = attrs['download'] or target.name
                        changed = True
                    elif tag in {'img', 'source', 'audio', 'video', 'image', 'track'} and not raw.startswith('data:'):
                        raise ValueError('Media source must be local: ' + raw)
        if changed:
            pieces = [k if v is None else k + '="' + html.escape(v, quote=True) + '"'
                      for k, v in attrs.items()]
            ending = '/>' if self.get_starttag_text().endswith('/>') else '>'
            self.parts.append('<' + tag + ' ' + ' '.join(pieces) + ending)
            return
        self.parts.append(self.get_starttag_text())

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == 'style':
            self.in_style = False
        if tag == 'script' and self.skip_script_end:
            self.skip_script_end = False
            return
        if tag == 'body':
            self.parts.extend(self.deferred)
        self.parts.append('</' + tag + '>')

    def handle_data(self, value):
        self.parts.append(embedded_css(value, ROOT) if self.in_style else value)

    def handle_entityref(self, value):
        self.parts.append('&' + value + ';')

    def handle_charref(self, value):
        self.parts.append('&#' + value + ';')

    def handle_comment(self, value):
        self.parts.append('<!--' + value + '-->')

    def handle_decl(self, value):
        self.parts.append('<!' + value + '>')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path,
                        default=ROOT.parent / 'proposal' / 'City_Xray_Immersive.html')
    output = parser.parse_args().output.resolve()
    exporter = ExportHTML()
    exporter.feed((ROOT / 'index.html').read_text())
    exporter.close()
    if exporter.registry_index is None:
        raise ValueError('No local ES module entrypoint found')
    exporter.parts[exporter.registry_index] = offline_runtime(exporter.entrypoints)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.html.tmp')
    temporary.write_text(''.join(exporter.parts))
    temporary.replace(output)
    print(f'{output} ({output.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
