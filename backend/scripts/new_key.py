"""Prints a new DATA_KEY for .env. Make it once per environment and keep a safe copy: without it the stored files cannot be opened."""
import base64
import os

if __name__ == "__main__":
    print(base64.b64encode(os.urandom(32)).decode())
