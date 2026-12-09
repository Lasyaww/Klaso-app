import os, json
from dotenv import load_dotenv
load_dotenv()
load_dotenv('backend/.env')
from app.services.ai_service import generate_quick_revision_cards

try:
    topics = ['General Computer Science Concepts', 'Operating Systems']
    cards = generate_quick_revision_cards(topics)
    print('--- Generated Cards ---')
    print(json.dumps(cards, indent=2))
    assert len(cards) > 0, "No cards generated"
    print("\nSUCCESS: Revision cards generated and parsed successfully!")
except Exception as e:
    print('--- Error ---')
    print(str(e))

