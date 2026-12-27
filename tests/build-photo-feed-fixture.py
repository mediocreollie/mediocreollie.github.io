"""Build a local, offline test fixture from the real journal HTML.
No Supabase calls or real wine entries are used."""
from pathlib import Path
import sys
root=Path(__file__).parent
app=Path(sys.argv[1]).read_text()
stub=(root/'photo-feed-fixture.js').read_text()
app=app.replace("const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');",stub)
app=app.replace('<h1>Wine Journal</h1>','<h1>Wine Journal</h1><p>Fictional entries · offline test</p>')
app=app.replace('</script>\n</body>', (root/'photo-feed-checks.js').read_text()+'\n</script>\n</body>')
Path(sys.argv[2]).write_text(app)
