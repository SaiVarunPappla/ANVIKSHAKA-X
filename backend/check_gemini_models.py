"""
Quick script to verify available Gemini embedding models.
"""
import os
import sys
from dotenv import load_dotenv
import google.generativeai as genai

# Load environment variables
load_dotenv()

# Configure Gemini
api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    print("ERROR: GEMINI_API_KEY not found in environment")
    sys.exit(1)

genai.configure(api_key=api_key)

print("=" * 60)
print("GEMINI EMBEDDING MODEL VERIFICATION")
print("=" * 60)
print()

# List all models
print("Fetching available Gemini models...")
models = genai.list_models()

print("\nModels supporting 'embedContent':")
print("-" * 60)

embedding_models = []
for model in models:
    if 'embedContent' in model.supported_generation_methods:
        embedding_models.append(model.name)
        print(f"  ✓ {model.name}")
        print(f"    Description: {model.description}")
        print()

if not embedding_models:
    print("  ✗ No embedding models found!")
    sys.exit(1)

# Test the first embedding model
test_model = embedding_models[0]
print(f"\nTesting embedding generation with: {test_model}")
print("-" * 60)

test_text = "Naval Standard Operating Procedure for Weather Limits"
print(f"Input text: '{test_text}'")

try:
    result = genai.embed_content(
        model=test_model,
        content=test_text,
        output_dimensionality=768
    )
    
    embedding = result['embedding']
    print(f"\n✓ Embedding generated successfully!")
    print(f"  Dimensions: {len(embedding)}")
    print(f"  First 5 values: {embedding[:5]}")
    print(f"  Vector type: {type(embedding)}")
    
except Exception as e:
    print(f"\n✗ Embedding generation failed: {e}")
    sys.exit(1)

print("\n" + "=" * 60)
print("SUCCESS: Gemini embedding model verified!")
print(f"Recommended model: {test_model}")
print("=" * 60)
