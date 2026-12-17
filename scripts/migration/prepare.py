"""Read nest360.org's resource hub and cache every resource it leads to, for the importer. Standard library only.

    npm run migration:prepare

1. The hub (nest360.org/resources) lists the cards: each card's section gives its audience, its blurb is the
   summary of an off-site card and the fallback introduction of a page, and its picture becomes the page's
   featured image (or an off-site card's thumbnail).
2. Each card on nest360.org (/project/...) is a page: its tabs and short headings become groups, and its files,
   embedded videos and the off-site links named in sources.json become resources.
3. Every file and picture is downloaded once (cached by URL between runs) and checked: it must be what its
   name says.

sources.json holds the reviewed settings: each card's content type, plus title or group fixes where the page's
own words don't work (e.g. "Download"). A card on the hub without settings stops the run, so a new card isn't
silently missed. Anything that can't be fetched (a dead link) is listed under "skipped" instead of stopping
the run. Writes .migration/manifest.json; nothing touches a database.
"""
import hashlib
import json
import os
import re
import ssl
import sys
from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, unquote, urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".migration"
MAX_BYTES = 30 * 1024 * 1024
NEST360 = {"nest360.org", "www.nest360.org"}

# The file types Documents accepts (collections/Documents.ts), and how to recognise each from its first bytes
FILE_TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "csv": "text/csv",
}
IMAGES = {"jpg", "jpeg", "png", "gif", "webp", "svg"}
# The pictures on the hub's cards, saved as featured images (Media accepts any image; SVGs aren't taken)
IMAGE_TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}
# Link text that says nothing about the file, e.g. "Download (PDF)" or "here"
FILLER_WORDS = {"click", "to", "download", "here", "pdf", "the", "all", "below", "now"}


def text(value):
    return re.sub(r"\s+", " ", value).strip()


class PageParser(HTMLParser):
    """The parts of a Divi page that matter, in order: headings, paragraphs, links, images and embedded players.

    Skips the site header, footer, navigation and cookie banner. Records which tab each part is in, and the
    tab buttons' labels."""

    SKIP = {"script", "style", "noscript", "header", "footer", "nav"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.events, self.tab_labels = [], []
        self.skipping = []  # [tag, depth] of the block being skipped
        self.divs = []  # for each open div: its tab number, or None
        self.open = []  # [tag, attrs, text, links inside] of each heading, paragraph or link being read
        self.in_controls = False

    def tab(self):
        return next((number for number in reversed(self.divs) if number is not None), None)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class") or ""
        if self.skipping:
            if tag == self.skipping[-1][0]:
                self.skipping[-1][1] += 1
            return
        if tag in self.SKIP or re.search(r"et-l--(header|footer)|cmplz", classes):
            self.skipping.append([tag, 1])
            return
        if tag == "div":
            match = re.search(r"\bet_pb_tab_(\d+)\b", classes) if re.search(r"\bet_pb_tab\b", classes) else None
            self.divs.append(int(match.group(1)) if match else None)
        if tag == "ul" and "et_pb_tabs_controls" in classes:
            self.in_controls = True
        if tag == "iframe":
            source = attrs.get("src") or attrs.get("data-src") or ""
            self.events.append({"kind": "iframe", "src": source, "text": text(attrs.get("title") or ""), "tab": self.tab()})
        if tag == "img":
            # Lazy-loading plugins move the address to data-src
            source = attrs.get("src") or attrs.get("data-src") or attrs.get("data-lazy-src") or ""
            self.events.append({"kind": "img", "src": source, "alt": text(attrs.get("alt") or ""), "tab": self.tab()})
        if tag in {"a", "p", "h1", "h2", "h3", "h4", "h5", "h6"}:
            self.open.append([tag, attrs, [], []])

    def handle_data(self, data):
        if not self.skipping:
            for element in self.open:
                element[2].append(data)

    def handle_endtag(self, tag):
        if self.skipping:
            if tag == self.skipping[-1][0]:
                self.skipping[-1][1] -= 1
                if not self.skipping[-1][1]:
                    self.skipping.pop()
            return
        if tag == "div" and self.divs:
            self.divs.pop()
        if tag == "ul" and self.in_controls:
            self.in_controls = False
        index = next((i for i in range(len(self.open) - 1, -1, -1) if self.open[i][0] == tag), None)
        if index is None:
            return
        kind, attrs, words, links = self.open.pop(index)
        value = text("".join(words))
        if kind == "a" and self.in_controls:
            self.tab_labels.append(value)
        elif kind == "a":
            event = {"kind": "a", "href": attrs.get("href") or "", "text": value, "tab": self.tab(), "new": False}
            self.events.append(event)
            for element in self.open:
                element[3].append(event)
        elif value:
            # WordPress marks a new file with a "NEW" badge after its link, in the same paragraph
            if kind == "p" and links and value.endswith(" NEW"):
                for event in links:
                    event["new"] = True
            self.events.append({"kind": kind, "text": value, "tab": self.tab()})


def parse(html):
    parser = PageParser()
    parser.feed(html)
    return parser


# ---- The hub --------------------------------------------------------------------------------------------

def read_hub(html, sections):
    """The cards on the hub, in order: title, link, blurb, audience (from the section it's under) and picture
    (the image above the title, if the card has its own)."""
    cards, audience, last_link, last_image, card = [], None, None, None, None
    for event in parse(html).events:
        if event["kind"] == "h2":
            audience = sections.get(event["text"])
            card, last_image = None, None
        elif event["kind"] == "a" and event["href"]:
            last_link = event
        elif event["kind"] == "img" and event["src"]:
            last_image = event
        elif event["kind"] == "h4" and audience and last_link:
            card = {"title": event["text"], "url": normal_url(last_link["href"]), "audience": audience, "blurb": ""}
            if last_image and extension(last_image["src"]) in IMAGE_TYPES:
                card["image"] = {"url": normal_url(last_image["src"]), "alt": last_image["alt"]}
            last_image = None  # one card's picture is never the next one's
            cards.append(card)
        elif event["kind"] == "p" and card and not card["blurb"]:
            card["blurb"] = event["text"]
    # A picture on several cards is a placeholder (NEST360 use one generic document graphic), not about any of
    # them: those cards go without, and show their PDF preview or their content type's icon instead
    uses = Counter(card["image"]["url"] for card in cards if "image" in card)
    for card in cards:
        if "image" in card and uses[card["image"]["url"]] > 1:
            del card["image"]
    return cards


# ---- One page -------------------------------------------------------------------------------------------

def normal_url(href, base="https://nest360.org/"):
    """An absolute address, with tracking and new-tab markers removed and videos in one form."""
    url = urljoin(base, href.strip())
    parts = urlparse(url)
    host = (parts.hostname or "").removeprefix("www.")
    if host == "youtube.com" and "v" in parse_qs(parts.query):
        return f"https://www.youtube.com/watch?v={parse_qs(parts.query)['v'][0]}"
    if host == "youtu.be":
        return f"https://www.youtube.com/watch?v={parts.path.strip('/')}"
    if host == "player.vimeo.com" and parts.path.startswith("/video/"):
        return f"https://vimeo.com/{parts.path.split('/')[2]}"
    return url.split("#")[0]


def extension(url):
    match = re.search(r"\.([a-z0-9]+)$", urlparse(url).path.lower())
    return match.group(1) if match else ""


def is_video(url):
    return (urlparse(url).hostname or "").removeprefix("www.") in {"youtube.com", "vimeo.com"}


def classify(url, link_text, allowed_links):
    """What a link on a page is: a file, a WordPress attachment page (which holds a file), a video, a chosen
    off-site link, or nothing to import (navigation, images, links to other cards' pages)."""
    parts = urlparse(url)
    if parts.scheme not in {"http", "https"}:
        return None
    if parts.hostname in NEST360:
        if extension(url) in FILE_TYPES and "/wp-content/uploads/" in parts.path:
            return "file"
        if extension(url) in IMAGES or parts.path.startswith("/project/"):
            return None
        if re.search(r"download|pdf", link_text, re.I) or url in allowed_links:
            return "attachment"
        return None
    if is_video(url):
        return "video"
    return "link" if url in allowed_links else None


def is_group_heading(value):
    # Short titles, not sentences ("Download and fill out the form below.") or questions
    return 0 < len(value) <= 80 and not value.endswith((".", "?", ":", "!"))


def extract(html, url, settings, blurb="", card_title=None):
    """A page's title, introduction and resources (with their group, in page order), before files are fetched.
    The title is the hub card's (what visitors know it by), unless the settings name one; heading is the page's own."""
    page = parse(html)
    events = page.events
    start = next((i for i, e in enumerate(events) if e["kind"] in {"h1", "h2"}), None)
    if start is None:
        raise ValueError(f"No page title found: {url}; review the page.")
    heading = events[start]["text"]
    title = settings.get("title") or card_title or heading
    links = {normal_url(link["url"] if isinstance(link, dict) else link) for link in settings.get("links", [])}
    skip = {normal_url(u) for u in settings.get("skip", [])}

    description, items, group = [], [], None
    for event in events[start + 1:]:
        if event["kind"] in {"h3", "h4", "h5", "h6"} and event["tab"] is None and is_group_heading(event["text"]):
            group = event["text"]
            continue
        # A paragraph comes after the links inside it, so one holding a resource is never taken as introduction
        if event["kind"] == "p" and not items and group is None and not event["text"].lower().startswith("download"):
            description.append(event["text"])
            continue
        if event["kind"] == "iframe":
            target = normal_url(event["src"], url)
            kind = "video" if is_video(target) else None
        elif event["kind"] == "a" and event["href"]:
            target = normal_url(event["href"], url)
            kind = classify(target, event["text"], links)
        else:
            continue
        if not kind or target in skip:
            continue
        in_tab = event["tab"] is not None and event["tab"] < len(page.tab_labels)
        items.append({
            "kind": kind,
            "url": target,
            "text": event["text"],
            "group": page.tab_labels[event["tab"]] if in_tab else (group or title),
            "new": event.get("new", False),
        })
    # Off-site links named in the settings but not found on the page are still imported, in the settings' order
    found = {item["url"] for item in items}
    for link in settings.get("links", []):
        target = normal_url(link["url"] if isinstance(link, dict) else link)
        if target not in found:
            items.append({"kind": "video" if is_video(target) else "link", "url": target, "text": "", "group": title, "new": False})
    if settings.get("flat"):
        for item in items:
            item["group"] = title
    return {"title": title, "heading": heading, "description": description or ([blurb] if blurb else [title]), "items": items}


def video_order(item):
    # Training video titles end with their place in the series, e.g. "CPAP: Setting up (2)"
    match = re.search(r"\((\d+)\)\s*$", item["text"])
    return int(match.group(1)) if match else 0


# ---- Fetching --------------------------------------------------------------------------------------------

def download(url):
    if urlparse(url).scheme != "https" or urlparse(url).hostname not in NEST360:
        raise ValueError(f"Unexpected source host: {url}")
    context = tls_context()
    with urlopen(Request(url, headers={"User-Agent": "NEST360-Migration/2.0"}), timeout=45, context=context) as response:
        if urlparse(response.url).scheme != "https" or urlparse(response.url).hostname not in NEST360:
            raise ValueError(f"Unexpected redirect: {response.url}")
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError(f"Source exceeds 30 MB: {url}")
        return data


def tls_context():
    context = ssl.create_default_context()
    # python.org's macOS installer may have no default CA file until its certificate setup is run.
    # Use the operating system's CA bundle in that case; never disable HTTPS verification.
    if (sys.platform == "darwin" and not context.get_ca_certs()
            and not os.environ.get("SSL_CERT_FILE") and not os.environ.get("SSL_CERT_DIR")):
        bundle = Path("/etc/ssl/cert.pem")
        if bundle.is_file():
            context.load_verify_locations(cafile=str(bundle))
    return context


def looks_like(data, kind):
    """The file is what its name says, not e.g. an HTML error page saved as .pdf."""
    if kind == "pdf":
        return data.startswith(b"%PDF-")
    if kind in {"docx", "xlsx", "pptx"}:
        return data.startswith(b"PK\x03\x04")
    if kind == "csv":
        head = data[:4096]
        return b"\x00" not in head and not head.lstrip().lower().startswith((b"<!doctype", b"<html"))
    if kind in {"jpg", "jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    if kind == "png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if kind == "webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if kind == "gif":
        return data.startswith((b"GIF87a", b"GIF89a"))
    return False


def final_address(url):
    """Where an address ends up after redirects, without downloading it. NEST360's attachment addresses
    (nest360.org/<name>/) redirect straight to their file."""
    if urlparse(url).scheme != "https" or urlparse(url).hostname not in NEST360:
        raise ValueError(f"Unexpected source host: {url}")
    request = Request(url, method="HEAD", headers={"User-Agent": "NEST360-Migration/2.0"})
    with urlopen(request, timeout=45, context=tls_context()) as response:
        return response.url


def attachment_file(html):
    """The file a WordPress attachment page (nest360.org/<name>/) offers, when it's a page rather than a redirect."""
    pattern = r"https?://(?:www\.)?nest360\.org/wp-content/uploads/[^\"'\s<>]+\.(?:" + "|".join(FILE_TYPES) + r")\b"
    match = re.search(pattern, html, re.I)
    return match.group(0) if match else None


def file_title(url):
    """A readable title from a file name, the last resort: "N360_Clinical-Scenarios-CPAP.pdf" → "Clinical Scenarios CPAP"."""
    name = unquote(Path(urlparse(url).path).stem)
    name = re.sub(r"^(N360|NEST360|NEST)[_-]", "", name, flags=re.I)
    name = re.sub(r"[_-](Final|WEB|PT)\b.*$", "", name, flags=re.I)
    name = re.sub(r"[_-]\d{1,4}([_-]\d{1,4}){1,2}$", "", name)
    return text(re.sub(r"[_-]+", " ", name))


def is_filler(link_text):
    words = re.findall(r"[a-z0-9]+", link_text.lower())
    return not words or all(word in FILLER_WORDS for word in words) or link_text.lower().startswith("http")


def is_portuguese(url):
    # NEST360's file naming marks Portuguese versions with "PT", e.g. "..._PT-Final_11-25-2024.pdf"
    return bool(re.search(r"(?:_|-)PT(?:_|-)", Path(urlparse(url).path).name, re.I))


# ---- Putting it together ---------------------------------------------------------------------------------

def build(hub_cards, sources, fetch_page, fetch_file, resolve=None):
    """The manifest, from the hub's cards and the reviewed settings. fetch_page(url) returns HTML;
    fetch_file(url) returns {file, sha256, mimetype, filename} or raises; resolve(url) gives the file an attachment
    address leads to (or None). Network failures become "skipped"."""
    resolve = resolve or (lambda url: attachment_file(fetch_page(url)))
    settings_by_url = {normal_url(url): value for url, value in sources["cards"].items()}
    cards = hub_cards + [{**card, "url": normal_url(card["url"]), "blurb": card.get("blurb", "")} for card in sources.get("extraCards", [])]
    missing = [card["url"] for card in cards if card["url"] not in settings_by_url]
    if missing:
        raise ValueError("Cards with no settings in sources.json (add them, then run again): " + ", ".join(missing))

    resources, projects, skipped, titles = {}, [], [], {}
    overrides = {}
    for settings in settings_by_url.values():
        for url, value in settings.get("items", {}).items():
            overrides[normal_url(url)] = value
        for link in settings.get("links", []):
            if isinstance(link, dict) and link.get("title"):
                overrides.setdefault(normal_url(link["url"]), {}).setdefault("title", link["title"])

    def add(key, data, audience, card=False):
        # A resource found on several pages is one resource, for each of their audiences. An off-site card's
        # own title and blurb win over the words of a page that links to the same place.
        if key in resources:
            if audience not in resources[key]["audience"]:
                resources[key]["audience"].append(audience)
            if card:
                resources[key].update(data)
        else:
            resources[key] = {**data, "audience": [audience]}
        return key

    def card_image(card):
        # The card's picture on the hub, as {"image": ...} to add to what the card becomes; a picture that
        # can't be fetched is skipped, and the card falls back to its preview or icon
        if not card.get("image"):
            return {}
        try:
            return {"image": {**fetch_file(card["image"]["url"]), "alt": card["image"]["alt"] or card["title"]}}
        except (URLError, ValueError, OSError) as error:
            skipped.append({"page": card["url"], "url": card["image"]["url"], "reason": f"Card picture: {error}"})
            return {}

    for card in cards:
        settings = settings_by_url[card["url"]]
        content_type = settings["contentType"]
        on_nest360 = urlparse(card["url"]).hostname in NEST360
        if not on_nest360:
            # An off-site card: a video or a link, described by its blurb on the hub
            kind = "video" if is_video(card["url"]) else "link"
            add(f"{kind}:{card['url']}", {
                "title": settings.get("title") or card["title"], "summary": card["blurb"] or card["title"],
                "resourceType": kind, "contentType": content_type, "language": "en",
                **({"videoUrl": card["url"]} if kind == "video" else {"externalUrl": card["url"]}),
                **card_image(card),
            }, card["audience"], card=True)
            continue

        print(f"Reading {card['url']}")
        try:
            page = extract(fetch_page(card["url"]), card["url"], settings, card["blurb"], card["title"])
        except (URLError, ValueError, OSError) as error:
            skipped.append({"page": card["url"], "url": card["url"], "reason": str(error)})
            continue

        # Where each group sits: where the page itself first has it. A fix that moves a resource into a group
        # doesn't move the group (only a group made by fixes alone sits at its first resource).
        groups, on_page, anywhere = {}, {}, {}
        for position, item in enumerate(page["items"]):
            url, kind = item["url"], item["kind"]
            if kind == "attachment":
                try:
                    resolved = resolve(url)
                except (URLError, ValueError, OSError) as error:
                    skipped.append({"page": card["url"], "url": url, "reason": f"Attachment page: {error}"})
                    continue
                if not resolved:
                    skipped.append({"page": card["url"], "url": url, "reason": "Attachment page has no file"})
                    continue
                url, kind = normal_url(resolved), "file"
                # A fix written for the attachment page's address applies to its file
                if item["url"] in overrides:
                    overrides.setdefault(url, overrides[item["url"]])
            override = overrides.get(url) or overrides.get(item["url"]) or {}
            group = override.get("group") or item["group"]
            anywhere.setdefault(group, position)
            if not override.get("group"):
                on_page.setdefault(group, position)
            if not is_filler(item["text"]) and url not in titles:
                titles[url] = re.sub(r"\s*\(\d+\)\s*$", "", item["text"]) if kind == "video" else item["text"]
            summary = f"Part of {page['title']}" + (f" ({group})." if group != page["title"] else ".")
            data = {
                "summary": summary, "contentType": override.get("contentType") or settings.get("groupTypes", {}).get(group) or content_type,
                "language": "pt" if is_portuguese(url) else "en",
            }
            if kind == "file":
                try:
                    data.update({"resourceType": "document", "fileUrl": url, **fetch_file(url)})
                except (URLError, ValueError, OSError) as error:
                    skipped.append({"page": card["url"], "url": url, "reason": str(error)})
                    continue
                key = f"file:{url}"
            elif kind == "video":
                data.update({"resourceType": "video", "videoUrl": url})
                key = f"video:{url}"
            else:
                data.update({"resourceType": "link", "externalUrl": url})
                key = f"link:{url}"
            add(key, data, card["audience"])
            entries = groups.setdefault(group, [])
            if key not in [entry["key"] for entry in entries]:
                entries.append({"key": key, "isNew": item["new"], "order": video_order(item) if kind == "video" else 0})
        if not groups:
            skipped.append({"page": card["url"], "url": card["url"], "reason": "No resources found on the page"})
            continue
        projects.append({
            "url": card["url"],
            "slug": urlparse(card["url"]).path.strip("/").split("/")[-1],
            "title": page["title"],
            "heading": page["heading"],
            "audience": card["audience"],
            "description": page["description"],
            "layout": "groups" if len(groups) > 1 else "list",
            **card_image(card),
            # Training videos in their series order; everything else as on the page
            "groups": [{"title": title, "resources": [{"key": e["key"], "isNew": e["isNew"]} for e in sorted(entries, key=lambda e: e["order"])]}
                       for title, entries in sorted(groups.items(), key=lambda group: on_page.get(group[0], anywhere[group[0]]))],
        })

    # Titles: a reviewed fix, else the link's own words wherever they say something, else the page title for a
    # page with one resource, else the file name
    single = {p["groups"][0]["resources"][0]["key"]: p["heading"] for p in projects if sum(len(g["resources"]) for g in p["groups"]) == 1}
    for key, resource in resources.items():
        url = resource.get("fileUrl") or resource.get("videoUrl") or resource.get("externalUrl")
        resource["title"] = ((overrides.get(url) or {}).get("title") or resource.get("title") or titles.get(url)
                             or single.get(key) or file_title(url))
        resource["key"] = key
    return {
        "version": 2,
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "resources": list(resources.values()),
        "projects": projects,
        "skipped": skipped,
    }


def prepare():
    sources = json.loads((Path(__file__).with_name("sources.json")).read_text())
    downloads = CACHE / "downloads"
    downloads.mkdir(parents=True, exist_ok=True)
    index_path = downloads / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {}
    pages = {}

    def fetch_page(url):
        if url not in pages:
            pages[url] = download(url).decode("utf-8", "replace")
        return pages[url]

    def fetch_file(url):
        # A resource's file, or a card's picture
        kind = extension(url)
        cached = index.get(url)
        if cached and (CACHE / cached["file"]).exists():
            return cached
        data = download(url)
        if not looks_like(data, kind):
            raise ValueError(f"Not a real .{kind} file")
        digest = hashlib.sha256(data).hexdigest()
        relative = f"downloads/{digest}.{kind}"
        (CACHE / relative).write_bytes(data)
        index[url] = {"file": relative, "sha256": digest, "mimetype": {**FILE_TYPES, **IMAGE_TYPES}[kind],
                      "filename": unquote(Path(urlparse(url).path).name)}
        index_path.write_text(json.dumps(index, indent=1) + "\n")
        return index[url]

    def resolve(url):
        final = final_address(url)
        if extension(final) in FILE_TYPES and "/wp-content/uploads/" in final:
            return final
        return attachment_file(fetch_page(url))

    hub = read_hub(fetch_page(sources["hub"]), sources["sections"])
    print(f"The hub lists {len(hub)} cards.")
    manifest = build(hub, sources, fetch_page, fetch_file, resolve)
    # Publish a manifest only once it's complete
    temporary = CACHE / "manifest.tmp.json"
    temporary.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    temporary.replace(CACHE / "manifest.json")

    kinds = {}
    for resource in manifest["resources"]:
        kinds[resource["resourceType"]] = kinds.get(resource["resourceType"], 0) + 1
    print(f"{len(hub)} hub cards → {len(manifest['projects'])} pages and {len(manifest['resources'])} resources "
          f"({kinds.get('document', 0)} files, {kinds.get('video', 0)} videos, {kinds.get('link', 0)} links).")
    for item in manifest["skipped"]:
        print(f"Skipped {item['url']} (on {item['page']}): {item['reason']}")
    print(f"Review {CACHE / 'manifest.json'} before importing.")


if __name__ == "__main__":
    try:
        prepare()
    except Exception as error:
        print(f"Preparation failed: {error}", file=sys.stderr)
        sys.exit(1)
