PYTHON ?= python

.PHONY: eval eval-offline test-model

eval:
	$(PYTHON) -m model.eval

eval-offline:
	$(PYTHON) -m model.eval --offline

test-model:
	$(PYTHON) -m pytest model/tests -v
