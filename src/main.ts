import './style.css';
import shaderCode from './shader.wgsl?raw';

async function init() {
  const canvas = document.getElementById('webgpu-canvas') as HTMLCanvasElement;
  
  if (!navigator.gpu) {
    throw new Error("WebGPU is not supported by your browser.");
  }
  
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("No appropriate WebGPU adapter found.");
  }
  
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu') as GPUCanvasContext;
  
  const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
  
  context.configure({
    device,
    format: presentationFormat,
    alphaMode: 'premultiplied',
  });
  
  const shaderModule = device.createShaderModule({
    label: 'Playground Shader',
    code: shaderCode,
  });
  
  const pipeline = device.createRenderPipeline({
    label: 'Playground Pipeline',
    layout: 'auto',
    vertex: {
      module: shaderModule,
      entryPoint: 'vertexMain',
    },
    fragment: {
      module: shaderModule,
      entryPoint: 'fragmentMain',
      targets: [{ format: presentationFormat }],
    },
  });
  
  // Create a buffer for uniforms: resolution (2f32), time (1f32), deltaTime (1f32) -> 4 * 4 = 16 bytes
  const uniformBufferSize = 16;
  const uniformBuffer = device.createBuffer({
    size: uniformBufferSize,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  
  const uniformArray = new Float32Array(4); // [res.x, res.y, time, deltaTime]
  
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      {
        binding: 0,
        resource: {
          buffer: uniformBuffer,
        },
      },
    ],
  });
  
  let layoutChanged = true;
  const observer = new ResizeObserver(() => { layoutChanged = true; });
  observer.observe(canvas);
  
  let previousTime = performance.now();
  let cumulativeTime = 0;
  
  function frame(currentTime: number) {
    const dt = (currentTime - previousTime) / 1000.0;
    previousTime = currentTime;
    cumulativeTime += dt;
    
    if (layoutChanged) {
      layoutChanged = false;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(1, width * window.devicePixelRatio);
      canvas.height = Math.max(1, height * window.devicePixelRatio);
    }
    
    // Update uniforms
    uniformArray[0] = canvas.width;
    uniformArray[1] = canvas.height;
    uniformArray[2] = cumulativeTime;
    uniformArray[3] = dt;
    device.queue.writeBuffer(uniformBuffer, 0, uniformArray);
    
    const commandEncoder = device.createCommandEncoder();
    const textureView = context.getCurrentTexture().createView();
    
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: textureView,
        clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    
    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(3); // Draw a single full-screen triangle
    renderPass.end();
    
    device.queue.submit([commandEncoder.finish()]);
    requestAnimationFrame(frame);
  }
  
  requestAnimationFrame(frame);
}

init().catch(console.error);
