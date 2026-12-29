# Shortcuts for this repository. `make` alone lists them.

.DEFAULT_GOAL := help
.PHONY: help quiz

help:
	@echo "make quiz   open the interactive quiz in your browser"

quiz:
	@xdg-open quiz/index.html 2>/dev/null || open quiz/index.html 2>/dev/null || echo "Open quiz/index.html in a browser"
