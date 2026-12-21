"""
Adresses des banques de sons à la version figée de l'application (SS.SOUND_PINS, js/sounds.js), pour que les mesures
portent sur les fichiers que l'application joue. Utilisé par sample-pitch.py, dirt-pitch.py, vcsl-local.py, live-drums.py.
"""
import os, re

_JS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'js', 'sounds.js')
_PINS = dict(re.findall(r"'([^'/]+/[^'/]+/[^'/]+)': '([0-9a-f]{40})'", open(_JS, encoding='utf-8').read()))


def figer(url):
    """https://raw.githubusercontent.com/auteur/dépôt/branche/… -> la même adresse au commit figé."""
    m = re.match(r'(https://raw\.githubusercontent\.com/)([^/]+/[^/]+)/([^/]+)/(.*)', url, re.S)
    sha = m and _PINS.get(m.group(2) + '/' + m.group(3))
    return f'{m.group(1)}{m.group(2)}/{sha}/{m.group(4)}' if sha else url
