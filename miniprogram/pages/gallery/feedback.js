const label={
 gallery_unavailable:'展厅暂未开放，请稍后再来',
 candidate_unconfigured:'此体验版本还未配置测试接口',
 network:'网络连接失败，请重试',login_required:'请先用微信登录',login_unavailable:'微信登录暂不可用，请重试',unavailable_colors:'部分配色已下架，请核对后继续',
 invalid_input:'请检查公司名称、联系人、手机号和收货地址',preparation_started:'样布已经备好啦。如需调整，请联系我们。',
 selection_conflict:'这张选样单刚有更新，请重新打开后再调整。',submission_conflict:'该次提交已发生变化，请先在历史选样中核对',
 not_found:'当前作品已下架',sample_color_unavailable:'此配色已下架',staff_unavailable:'选样暂不可提交，请稍后重试'
};
const message=error=>label[error.message]||'暂时无法完成，请重试';

module.exports={message};
