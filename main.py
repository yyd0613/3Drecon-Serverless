import torch
import os
import subprocess
import base64
import io
import time
from PIL import Image
from spirit_gpu import start, Env
from typing import Dict, Any
import json
from concurrent.futures import ThreadPoolExecutor


# 获取当前工作目录
WORKSPACE_DIR = "/workspace"

# 配置参数
CONFIG_PATH = os.path.join(WORKSPACE_DIR, "SIFU", "configs", "sifu.yaml")
GPU_ID = "0"
INPUT_DIR = os.path.join(WORKSPACE_DIR, "SIFU", "examples")
OUTPUT_DIR = os.path.join(WORKSPACE_DIR, "SIFU", "results")
SMPL_OBJ_DIR = os.path.join(OUTPUT_DIR, "sifu", "obj")  # 保存 obj 的目录
LOOP_SMPL = "100"
LOOP_CLOTH = "200"
HPS_TYPE = "pixie"

# 任务状态存储（模拟）
TASKS = {}  # 任务 ID -> 任务状态和结果
executor = ThreadPoolExecutor(max_workers=10)  # 线程池执行器

def get_obj_file(input_image_name):
    """ 根据输入图片名获取对应的 .obj 文件 """
    obj_file_name = f"{input_image_name}_refine.obj"
    obj_file_path = os.path.join(SMPL_OBJ_DIR, obj_file_name)
    if os.path.exists(obj_file_path):
        return obj_file_path
    return None

def encode_file_to_base64(file_path):
    """ 读取文件并转换为 Base64 """
    with open(file_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")
    
def decode_base64_to_image(base64_string):
    """ 将 Base64 编码的字符串转换为 PIL 图片 """
    image_data = base64.b64decode(base64_string)
    image = Image.open(io.BytesIO(image_data))
    return image

def handler(request: Dict[str, Any], env: Env):
    print(f"Received request: {request}")

    # 检查请求格式
    if "input" not in request or "image" not in request["input"] or "filename" not in request["input"]:
        return {"error": "Invalid request format. Expecting Base64 image and filename."}

    base64_image = request["input"]["image"]
    filename = request["input"]["filename"]

    # 获取上传图片的名称（去除扩展名）
    input_image_name = os.path.splitext(filename)[0]
    file_extension = os.path.splitext(filename)[1].lower()

    # 确保文件格式正确
    valid_extensions = [".jpg", ".png"]
    if file_extension not in valid_extensions:
        return {"error": "Only JPG and PNG files are supported"}

    # 解码 Base64 图片
    try:
        for f in os.listdir(INPUT_DIR):
            os.remove(os.path.join(INPUT_DIR, f))
        image = decode_base64_to_image(base64_image)
        target_image_path = os.path.join(INPUT_DIR, filename)
        image.save(target_image_path)
    except Exception as e:
        return {"error": f"Failed to decode Base64 image: {str(e)}"}

    # 生成任务 ID - 使用符合API要求的格式
    task_id = f"req_{int(time.time() * 1000)}"  # 添加前缀，确保格式一致

    # 存储任务状态
    TASKS[task_id] = {
        "status": "pending",
        "filename": filename,
        "result": None,
        "error": None,
        "serverlessID": env.serverless_id,  # 保存serverlessID
        "createdAt": time.time()  # 添加创建时间，用于过期检查
    }

    # 提交任务到线程池
    TASKS[task_id]["future"] = executor.submit(process_task, task_id)

    # 返回任务 ID，确保字段名一致
    return {"task_id": task_id, "requestID": task_id}

def status_handler(request: Dict[str, Any], env: Env):
    """ 查询任务状态 """
    print(f"Status request received: {request}")
    request_ids = request.get("requestIDs", [])
    statuses = []
    
    # 清理过期任务
    current_time = time.time()
    expired_tasks = []
    for tid, task_data in TASKS.items():
        # 任务超过30分钟自动过期
        if current_time - task_data.get("createdAt", 0) > 1800:  # 30分钟 = 1800秒
            expired_tasks.append(tid)
    
    # 从存储中移除过期任务
    for tid in expired_tasks:
        if tid in TASKS:
            del TASKS[tid]
    
    # 如果没有提供任务ID，返回空状态列表
    if not request_ids:
        return {"statuses": []}

    for task_id in request_ids:
        # 记录请求信息以便调试
        print(f"Checking status for task: {task_id}")
        
        if task_id not in TASKS:
            # 任务不存在或已过期
            statuses.append({
                "requestID": task_id,
                "serverlessID": env.serverless_id,
                "statusCode": 404,
                "status": "failed",
                "message": "Task not found or expired. Tasks expire after 30 minutes."
            })
            continue

        task = TASKS[task_id]

        if task["status"] == "pending" or task["status"] == "processing":
            # 检查任务是否完成
            if "future" in task and task["future"].done():
                try:
                    result = task["future"].result()
                    task["status"] = "completed"
                    task["result"] = result
                except Exception as e:
                    task["status"] = "failed"
                    task["error"] = str(e)

        if task["status"] == "completed":
            statuses.append({
                "statusCode": 200,
                "serverlessID": env.serverless_id,
                "requestID": task_id,
                "status": "succeed",
                "message": "Task completed successfully",
                "result": task.get("result", {}).get("obj_file")
            })
        elif task["status"] == "failed":
            statuses.append({
                "statusCode": 500,
                "serverlessID": env.serverless_id,
                "requestID": task_id,
                "status": "failed",
                "message": task.get("error", "Task failed")
            })
        else:
            statuses.append({
                "statusCode": 200,
                "serverlessID": env.serverless_id,
                "requestID": task_id,
                "status": "processing",
                "message": "Task is still processing"
            })

    # 记录返回结果以便调试
    print(f"Returning statuses: {statuses}")
    return {"statuses": statuses}

def process_task(task_id: str):
    """ 处理任务 """
    print(f"开始处理任务: {task_id}")
    task = TASKS[task_id]
    input_image_name = os.path.splitext(task["filename"])[0]

    # 更新任务状态为处理中
    task["status"] = "processing"

    try:
        # 执行 SIFU 推理
        command = [
            "python", "-m", "apps.infer",
            "-cfg", CONFIG_PATH,
            "-gpu", GPU_ID,
            "-in_dir", INPUT_DIR,
            "-out_dir", OUTPUT_DIR,
            "-loop_smpl", LOOP_SMPL,
            "-loop_cloth", LOOP_CLOTH,
            "-hps_type", HPS_TYPE
        ]
        
        print(f"执行命令: {' '.join(command)}")
        
        # 捕获命令输出以便调试
        process = subprocess.run(
            command, 
            check=True, 
            capture_output=True, 
            text=True
        )
        
        print(f"命令执行完成，标准输出: {process.stdout[:500]}...")  # 只打印前500个字符
        if process.stderr:
            print(f"标准错误输出: {process.stderr}")

        # 获取对应的 OBJ 文件
        obj_path = get_obj_file(input_image_name)
        print(f"查找 OBJ 文件: {input_image_name} -> {obj_path}")
        
        if not obj_path:
            print(f"未找到 OBJ 文件，检查目录 {SMPL_OBJ_DIR} 的内容")
            obj_files = os.listdir(SMPL_OBJ_DIR) if os.path.exists(SMPL_OBJ_DIR) else []
            print(f"目录内容: {obj_files}")
            raise Exception(f"No corresponding OBJ file generated for {input_image_name}")

        # 编码 OBJ 文件为 Base64
        print(f"编码 OBJ 文件: {obj_path}")
        encoded_obj = encode_file_to_base64(obj_path)
        print(f"OBJ 文件编码完成，长度: {len(encoded_obj)}")

        # 返回 OBJ 文件的 Base64 编码
        return {"obj_file": encoded_obj}

    except subprocess.CalledProcessError as e:
        error_msg = f"推理失败: {str(e)}, 返回码: {e.returncode}"
        if hasattr(e, 'output'):
            error_msg += f", 输出: {e.output}"
        if hasattr(e, 'stderr'):
            error_msg += f", 错误: {e.stderr}"
        print(error_msg)
        raise Exception(error_msg)
    except Exception as e:
        print(f"处理任务时出错: {str(e)}")
        raise

start({
    "handler": handler,
    "routes": {
        "/status": status_handler,
        "/v1/status": status_handler
    }
})