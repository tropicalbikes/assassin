import sys, numpy as np
from ai_edge_litert.interpreter import Interpreter
model, inp, outprefix = sys.argv[1], sys.argv[2], sys.argv[3]
i = Interpreter(model); i.allocate_tensors()
d = i.get_input_details()[0]
x = np.fromfile(inp, dtype=np.float32).reshape(d['shape'])
i.set_tensor(d['index'], x); i.invoke()
for k, o in enumerate(i.get_output_details()):
    i.get_tensor(o['index']).astype(np.float32).tofile(f"{outprefix}{k}.bin")
