const text = await (await fetch("https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/raw/main/tokenizer_config.json")).text();
for (const key of ["model_max_length", "pad_token", "eos_token", "tokenizer_class"]) {
  const match = text.match(new RegExp(`"${key}"\\s*:\\s*("[^"]*"|\\d+|true|false|null)`));
  console.log(key, match ? match[1] : "missing");
}
const cfg = await (await fetch("https://huggingface.co/google/siglip2-base-patch16-224/raw/main/config.json")).json();
console.log("max_position", cfg.text_config?.max_position_embeddings, "vocab", cfg.text_config?.vocab_size);
