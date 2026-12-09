import os, requests
from dotenv import load_dotenv
load_dotenv()
load_dotenv('backend/.env')
api_key = os.getenv('GROQ_API_KEY')
headers = {'Authorization': f'Bearer {api_key}'}
response = requests.get('https://api.groq.com/openai/v1/models', headers=headers)
models = response.json()
print("Available Models:")
if 'data' in models:
    for m in models['data']:
        print(f"- {m['id']}")
else:
    print(models)
