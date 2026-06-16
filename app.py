import os
import requests
import feedparser
from bs4 import BeautifulSoup
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
_cached_data = None

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        xml_content = response.text
        
        feed = feedparser.parse(xml_content)
        items = []
        for entry in feed.entries:
            date = entry.title  # e.g., "June 15, 2026"
            
            # Use alternative link if available
            link = getattr(entry, 'link', 'https://cloud.google.com/bigquery/docs/release-notes')
            
            content_html = ""
            if hasattr(entry, 'content') and entry.content:
                content_html = entry.content[0].value
            elif hasattr(entry, 'summary'):
                content_html = entry.summary
                
            if not content_html:
                continue
                
            soup = BeautifulSoup(content_html, 'html.parser')
            h3_elements = soup.find_all('h3')
            
            if not h3_elements:
                # If there are no <h3> dividers, treat the whole content block as a single update
                text_content = soup.get_text().strip()
                items.append({
                    'date': date,
                    'type': 'Update',
                    'html': content_html,
                    'text': text_content,
                    'link': link
                })
            else:
                # Group sibling elements by <h3> tags
                current_type = None
                current_desc_parts = []
                
                # soup.contents gives top-level nodes in the parsed document
                for child in soup.contents:
                    name = getattr(child, 'name', None)
                    if name == 'h3':
                        # Save the previous group if we already have one
                        if current_type and current_desc_parts:
                            desc_html = "".join(str(c) for c in current_desc_parts)
                            desc_text = BeautifulSoup(desc_html, 'html.parser').get_text().strip()
                            items.append({
                                'date': date,
                                'type': current_type,
                                'html': desc_html,
                                'text': desc_text,
                                'link': link
                            })
                        current_type = child.get_text().strip()
                        current_desc_parts = []
                    elif current_type:
                        current_desc_parts.append(child)
                
                # Save the final group
                if current_type and current_desc_parts:
                    desc_html = "".join(str(c) for c in current_desc_parts)
                    desc_text = BeautifulSoup(desc_html, 'html.parser').get_text().strip()
                    items.append({
                        'date': date,
                        'type': current_type,
                        'html': desc_html,
                        'text': desc_text,
                        'link': link
                    })
        return items, None
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    global _cached_data
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if _cached_data is None or force_refresh:
        data, error = fetch_and_parse_feed()
        if error:
            if _cached_data is not None:
                # Return stale cache with a warning if the live fetch fails
                return jsonify({
                    'status': 'stale_success',
                    'error': f"Failed to fetch live data: {error}. Serving cached release notes.",
                    'notes': _cached_data
                })
            return jsonify({
                'status': 'error',
                'error': error,
                'notes': []
            }), 500
        _cached_data = data
        
    return jsonify({
        'status': 'success',
        'notes': _cached_data
    })

if __name__ == '__main__':
    # Run the server on localhost:5000
    app.run(debug=True, host='127.0.0.1', port=5000)
