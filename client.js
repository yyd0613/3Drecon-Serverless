let serverlessID ="d41c0eba93d2";
let apiSecret="a2557eef34c24d789ce9e0ff37ae0c36";

queuePrompt = async () => {
    console.log("发送请求...");

    // const serverlessID = document.getElementById('serverlessID').value;
    // const apiSecret = document.getElementById('apiSecret').value;
    const imageUpload = document.getElementById('imageUpload').files[0];

    if (!serverlessID || !apiSecret || !imageUpload) {
        document.getElementById('message').innerText = "请填写所有字段并上传图片！";
        return;
    }

    console.log("服务器 ID:", serverlessID);
    console.log("API 密钥:", apiSecret);
    console.log("上传的文件:", imageUpload.name);

    document.getElementById('message').innerText = "计算中.....";
    const statusElem = document.getElementById('status');
    statusElem.style.display = "inline-block";

    const reader = new FileReader();
    reader.readAsDataURL(imageUpload);  // 读取文件并转换为 Base64
    reader.onload = async () => {
        const base64Image = reader.result.split(',')[1]; // 去掉 Data URL 头部
        console.log("图片已转换为 Base64");

        // 移除 webhook 字段
        const payload = JSON.stringify({
            input: {
                image: base64Image,
                filename: imageUpload.name  // 传递原始文件名
            },
            reoute:"handler_img",
        });

        try {
            console.log("发送任务请求到服务器...");

            // 发送同步请求
            const taskResponse = fetch(`https://api-serverless.datastone.cn/v1/${serverlessID}/sync`, {
                method: 'POST',
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiSecret}`
                },
                body: payload
            });

            if (!taskResponse.ok) {
                const errorText = await taskResponse.text();
                console.error("任务提交失败:", taskResponse.status, errorText);
                throw new Error(`任务提交失败: ${taskResponse.status} ${errorText}`);
            } else {
                document.getElementById('message').innerText="任务提交成功！,请稍后点击获取obj按钮，查看结果";
            }

            // const taskData = await taskResponse.json();
            // console.log("完整的任务响应数据:", taskData); // 打印完整的响应数据
            
            // // 检查响应格式
            // if (!taskData) {
            //     throw new Error("服务器未返回任何数据");
            // }
            
            // // 任务ID可能在不同字段中
            // const taskId = taskData.task_id || taskData.taskId || taskData.requestID || taskData.id;

            // if (!taskId) {
            //     console.error("无法找到任务ID，完整响应:", taskData);
            //     throw new Error("无法从服务器响应中提取任务ID");
            // }

            // console.log("任务已提交，任务 ID:", taskId);
            // document.getElementById('message').innerText = `任务已提交，ID: ${taskId.substring(0, 8)}...`;

            // // 轮询任务状态
            // const pollInterval = 10000; // 改为每 10 秒轮询一次
            // const maxRetries = 60; // 最多轮询 10 分钟（10 秒 x 60 次）
            // let retries = 0;
            // let customErrorMessage = null;

            // const pollTask = async () => {
            //     try {
            //         // 更新UI状态
            //         const progress = Math.min(100, (retries / maxRetries) * 100).toFixed(0);
            //         document.getElementById('message').innerText = `处理中... (${retries+1}/${maxRetries})`;
                    
            //         // 确保请求路径格式正确
            //         const statusResponse = await fetch(`https://api-serverless.datastone.cn/v1/${serverlessID}/status?poll=${retries}`, {
            //             method: 'POST',
            //             headers: {
            //                 "Content-Type": "application/json",
            //                 "Authorization": `Bearer ${apiSecret}`
            //             },
            //             body: JSON.stringify({
            //                 requestIDs: [taskId]
            //             })
            //         });

            //         if (!statusResponse.ok) {
            //             throw new Error(`获取任务状态失败: ${statusResponse.status}`);
            //         }

            //         const statusData = await statusResponse.json();
            //         console.log("任务状态:", statusData);

            //         // 检查状态响应格式
            //         if (!statusData.statuses || !Array.isArray(statusData.statuses)) {
            //             console.error("状态响应格式异常:", statusData);
            //             throw new Error("服务器返回的状态数据格式异常");
            //         }

            //         // 查找当前任务的状态
            //         let taskStatus = statusData.statuses.find(status => status.requestID === taskId);
            //         console.log("当前任务状态:", taskStatus);
                    
            //         // 如果通过requestID找不到，尝试检查其他字段
            //         if (!taskStatus && statusData.statuses.length > 0) {
            //             taskStatus = statusData.statuses[0];  // 假设只请求了一个任务
            //             console.log("使用第一个返回的状态:", taskStatus);
            //         }
                    
            //         // 如果没有找到任务状态
            //         if (!taskStatus) {
            //             console.error("任务ID未在响应中找到:", taskId);
            //             console.error("所有返回的状态:", statusData.statuses);
                        
            //             // 尝试多轮询几次
            //             retries++;
            //             if (retries < maxRetries) {
            //                 console.log(`任务ID未找到，尝试重新轮询 (${retries}/${maxRetries})...`);
            //                 document.getElementById('message').innerText = `任务处理中，正在等待结果... (${retries}/${maxRetries})`;
            //                 setTimeout(pollTask, pollInterval);
            //                 return;
            //             } else {
            //                 statusElem.style.display = "none";
            //                 document.getElementById('message').innerText = "任务ID未找到，请重试。";
            //                 return;
            //             }
            //         }

            //         if (taskStatus) {
            //             if (taskStatus.statusCode === 200 && taskStatus.status === "succeed") {
            //                 // 任务完成，获取结果
            //                 statusElem.style.display = "none";
            //                 document.getElementById('message').innerText = "3D 模型生成成功！";

            //                 // 如果结果是Base64编码的OBJ文件
            //                 if (taskStatus.result) {
            //                     try {
            //                         // 将 Base64 转换为正常的 OBJ 文件
            //                         const objContent = atob(taskStatus.result); // 解码 Base64
            //                         const objBlob = new Blob([objContent], { type: "text/plain" }); // 创建文本文件
            //                         const objURL = URL.createObjectURL(objBlob);

            //                         const resultDownload = document.getElementById('resultDownload');
            //                         resultDownload.href = objURL;
            //                         resultDownload.download = `${imageUpload.name.split('.')[0]}_generated.obj`; // 使用原始文件名
            //                         resultDownload.style.display = "block";
            //                         resultDownload.innerText = "点击下载 3D 模型";
            //                     } catch (decodeError) {
            //                         console.error("解码结果失败:", decodeError);
            //                         document.getElementById('message').innerText = "解码3D模型数据失败，请联系客服。";
            //                     }
            //                 }
            //                 // 如果结果是下载链接
            //                 else if (taskStatus.downloadUrl) {
            //                     const resultDownload = document.getElementById('resultDownload');
            //                     resultDownload.href = taskStatus.downloadUrl;
            //                     resultDownload.download = `${imageUpload.name.split('.')[0]}_generated.obj`; // 使用原始文件名
            //                     resultDownload.style.display = "block";
            //                     resultDownload.innerText = "点击下载 3D 模型";
            //                 } else {
            //                     document.getElementById('message').innerText = "任务成功，但未找到下载数据，请联系客服。";
            //                     console.error("任务成功但未找到结果数据:", taskStatus);
            //                 }
            //             } else if (taskStatus.statusCode === 404) {
            //                 // 请求状态已被清理
            //                 statusElem.style.display = "none";
            //                 document.getElementById('message').innerText = "请求状态已被清理，请重试。";
            //             } else if (taskStatus.statusCode !== 200) {
            //                 // 其他错误状态
            //                 console.error("任务失败，状态码:", taskStatus.statusCode);
            //                 console.error("任务失败，消息:", taskStatus.message);
            //                 statusElem.style.display = "none";
            //                 document.getElementById('message').innerText = `任务失败: ${taskStatus.message || '未知错误'}`;
            //             } else if (taskStatus.status === "pending" || taskStatus.status === "processing") {
            //                 // 任务仍在处理中，继续轮询
            //                 console.log(`任务仍在处理中 (${taskStatus.status})，继续轮询... (${retries+1}/${maxRetries})`);
            //                 retries++;
            //                 if (retries < maxRetries) {
            //                     setTimeout(pollTask, pollInterval);
            //                 } else {
            //                     // 超时
            //                     statusElem.style.display = "none";
            //                     document.getElementById('message').innerText = "请求超时，请重试。";
            //                 }
            //             } else {
            //                 // 未知状态
            //                 console.log("任务处于未知状态:", taskStatus);
            //                 retries++;
            //                 if (retries < maxRetries) {
            //                     setTimeout(pollTask, pollInterval);
            //                 } else {
            //                     // 超时
            //                     statusElem.style.display = "none";
            //                     document.getElementById('message').innerText = "请求超时，请重试。";
            //                 }
            //             }
            //         } else {
            //             // 任务ID未找到
            //             statusElem.style.display = "none";
            //             document.getElementById('message').innerText = "任务ID未找到，请重试。";
            //         }
            //     } catch (error) {
            //         console.error("轮询任务状态失败:", error);
            //         retries++;
            //         if (customErrorMessage) {
            //             document.getElementById('message').innerText = customErrorMessage;
            //             statusElem.style.display = "none";
            //         } else if (retries < maxRetries) {
            //             console.log(`轮询失败，准备重试 (${retries}/${maxRetries})...`);
            //             setTimeout(pollTask, pollInterval);
            //         } else {
            //             statusElem.style.display = "none";
            //             document.getElementById('message').innerText = "请求失败，请重试。原因: " + error.message;
            //         }
            //     }
            // };

            // pollTask(); // 开始轮询

        } catch (error) {
            console.error("发生错误:", error);
            document.getElementById('message').innerText = "发送到后台运行，等待3分钟，然后点击“获取obj”";
            statusElem.style.display = "none";
        }
    };
};


getObj = async () => {

    console.log("发送请求...");

    // const serverlessID = document.getElementById('serverlessID').value;
    // const apiSecret = document.getElementById('apiSecret').value;

    console.log("服务器 ID:", serverlessID);
    console.log("API 密钥:", apiSecret);
    console.log("上传的文件:", imageUpload.name);
       
        try {
            console.log("发送任务请求到服务器...");

       // 发送同步请求
       const taskResponse = fetch(`https://api-serverless.datastone.cn/v1/${serverlessID}/sync`, {
        method: 'POST',
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiSecret}`
        },
        body: JSON.stringify({
            reoute:"obj",
            input: ""
        })
    }).then(response => response.json())
    .then(data =>{
        console.log(data)
        base64ToFile(data.obj, "3d.obj")
    } );
        } catch (error) {
            console.error("发生错误:", error);
            document.getElementById('message').innerText = "请求失败，请重试。";
            statusElem.style.display = "none";
        }
    
};

function base64ToFile(base64, fileName) {
    // 将Base64字符串解码为二进制数据
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);

    // 创建Blob对象
    const blob = new Blob([byteArray], { type: 'application/octet-stream' });

    // 创建下载链接
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName;

    // 触发下载
    document.body.appendChild(link);
    link.click();

    // 清理
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

















