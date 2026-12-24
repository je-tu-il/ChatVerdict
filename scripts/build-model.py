"""Transforme un modèle BERT (safetensors) en un fichier compact lu par src/brain.js.
Usage : python scripts/build-model.py <dossier du modèle> src/model
Poids sur 8 bits, une échelle par ligne ; vocabulaire dans l'ordre d'origine."""
import json, sys, struct, numpy as np
from safetensors.numpy import load_file
src, out = sys.argv[1], sys.argv[2]
cfg, w = json.load(open(src + '/config.json')), load_file(src + '/model.safetensors')
names, blob = [], bytearray()
def add(name, a):
    a = np.atleast_2d(a.astype(np.float32)); scale = np.maximum(np.abs(a).max(1), 1e-9) / 127
    while len(blob) % 4: blob.append(0)
    names.append([name, *a.shape, len(blob)]); blob.extend(scale.astype('<f4').tobytes()); blob.extend(np.round(a / scale[:, None]).astype(np.int8).tobytes())
e = 'bert.embeddings.'
add('word', w[e + 'word_embeddings.weight']); add('pos', w[e + 'position_embeddings.weight'][:160] + w[e + 'token_type_embeddings.weight'][0])
add('en', w[e + 'LayerNorm.weight']); add('eb', w[e + 'LayerNorm.bias'])
for i in range(cfg['num_hidden_layers']):
    p = f'bert.encoder.layer.{i}.'
    for k, n in dict(q='attention.self.query', k='attention.self.key', v='attention.self.value', o='attention.output.dense', a='attention.output.LayerNorm', i='intermediate.dense', d='output.dense', n='output.LayerNorm').items():
        add(f'{i}{k}w', w[p + n + '.weight']); add(f'{i}{k}b', w[p + n + '.bias'])
add('pw', w['bert.pooler.dense.weight']); add('pb', w['bert.pooler.dense.bias']); add('cw', w['classifier.weight']); add('cb', w['classifier.bias'])
head = json.dumps({'layers': cfg['num_hidden_layers'], 'heads': cfg['num_attention_heads'], 'size': cfg['hidden_size'], 'tensors': names}).encode()
head += b' ' * (-len(head) % 4)
open(out + '/tone.bin', 'wb').write(struct.pack('<I', len(head)) + head + blob)
open(out + '/vocab.txt', 'w', encoding='utf-8', newline='\n').write(open(src + '/vocab.txt', encoding='utf-8').read())
